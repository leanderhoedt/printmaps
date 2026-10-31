#!/usr/bin/env node
import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"

// Claude Code PreToolUse hook (.claude/settings.json): blocks raw git commands that write the index, refs, the
// working tree or worktrees, so every write goes through GitButler `but` (CLAUDE.md, ADR-0002). Read-only git stays
// allowed; this file's lists are the authority. It reads the Bash tool input as JSON on stdin; exit 2 blocks the call
// and stderr tells the agent why.
// It parses the command like a shell. Text in quotes (a commit message) and quoted heredocs fed to cat or python are
// data. It checks: a git command that starts a command (anything not known to be read-only is blocked); the known
// write subcommands wherever `git` appears (after `do`, `then`, `{`, `!`, `xargs`, `timeout`, `find -exec`, `sudo -u x`
// …); `$(…)` and backtick substitutions, also inside double quotes and unquoted heredocs; `bash -c`, `sh -c`, `zsh -c`
// and `eval` strings behind any wrapper; heredocs fed to a shell; and `git status`, `git diff` and `git describe
// --dirty` without GIT_OPTIONAL_LOCKS=0 (or --no-optional-locks), which refresh the index.
// Limits: text piped into a shell (`echo … | sh`), script files, and write subcommands missing from WRITES when `git`
// does not start the command. CLAUDE.md forbids such workarounds.

const READ_ONLY = new Set([
  "status",
  "log",
  "diff",
  "show",
  "rev-parse",
  "merge-base",
  "ls-files",
  "ls-tree",
  "archive",
  "cat-file",
  "grep",
  "blame",
  "for-each-ref",
  "rev-list",
  "describe",
  "shortlog",
  "help",
  "version",
  "check-ignore",
  "name-rev",
  "show-ref",
  "count-objects",
  "whatchanged",
  "diff-tree",
  "diff-index",
  "diff-files",
  "var",
  "check-attr",
  "ls-remote",
  "cherry",
  "range-diff",
  "show-branch",
  "fsck",
  "format-patch",
  "verify-commit",
  "verify-tag",
  "merge-tree",
  // writes a new repository elsewhere; it refuses a non-empty directory, so never this one
  "clone",
])
// They refresh the index's stat cache unless optional locks are off (docs/review/GIT-INDEX.md): status,
// diff and describe --dirty, handled in gitProblem.
// Subcommands that write. A `git` word that does not start its command is blocked only for these, so `grep git docs`
// stays allowed; at the start of a command every subcommand not known to be read-only is blocked.
const WRITES = new Set([
  "add",
  "am",
  "apply",
  "bisect",
  "branch",
  "checkout",
  "checkout-index",
  "cherry-pick",
  "clean",
  "commit",
  "commit-tree",
  "config",
  "fast-import",
  "fetch",
  "filter-branch",
  "filter-repo",
  "gc",
  "init",
  "maintenance",
  "merge",
  "mergetool",
  "mv",
  "notes",
  "pack-refs",
  "prune",
  "pull",
  "push",
  "read-tree",
  "rebase",
  "reflog",
  "remote",
  "repack",
  "replace",
  "reset",
  "restore",
  "revert",
  "rm",
  "sparse-checkout",
  "stage",
  "stash",
  "submodule",
  "switch",
  "symbolic-ref",
  "tag",
  "update-index",
  "update-ref",
  "worktree",
  "write-tree",
])
const CONFIG_WRITE =
  /^(--unset|--unset-all|--remove-section|--rename-section|--add|--replace-all|--edit|-e|set|unset|edit|remove-section|rename-section)$/
const BRANCH_WRITE =
  /^(-d|-D|--delete|-m|-M|--move|-c|-C|--copy|-f|--force|-u|--set-upstream-to(=.*)?|--unset-upstream|-t|--track(=.*)?|--no-track|--edit-description)$/
// Subcommands that are read-only only in some forms: allowed when the test passes on the arguments after them.
const SOMETIMES = {
  branch: (args) =>
    !args.some((a) => BRANCH_WRITE.test(a)) &&
    (args.every((a) => a.startsWith("-")) ||
      args.some((a) => /^(-l|--list|--(no-)?contains|--(no-)?merged|--points-at)$/.test(a))),
  config: (args) =>
    !args.some((a) => CONFIG_WRITE.test(a)) &&
    (args.some((a) =>
      /^(--get|--get-all|--get-regexp|--get-urlmatch|--list|-l|get|list)$/.test(a),
    ) ||
      args.filter((a) => !a.startsWith("-")).length === 1), // `git config <key>` reads
  stash: (args) => ["list", "show"].includes(args[0]),
  worktree: (args) => args[0] === "list",
  remote: (args) => args.length === 0 || ["-v", "--verbose", "show", "get-url"].includes(args[0]),
  reflog: (args) =>
    args.length === 0 || args[0] === "show" || (args[0].startsWith("-") && args[0] !== "--expire"),
  apply: (args) =>
    args.some((a) => /^(--check|--stat|--numstat|--summary)$/.test(a)) &&
    !args.some((a) => /^(--cached|--index|--apply)$/.test(a)),
  tag: (args) =>
    !args.some((a) => /^(-d|--delete)$/.test(a)) &&
    (args.every((a) => /^(--sort|--format|--column|--color|-n)/.test(a)) ||
      args.some((a) => /^(-l|--list|--(no-)?contains|--points-at|--(no-)?merged)$/.test(a))),
  "symbolic-ref": (args) =>
    !args.some((a) => /^(-d|--delete)$/.test(a)) &&
    args.filter((a) => !a.startsWith("-")).length <= 1,
  "hash-object": (args) => !args.includes("-w"),
  notes: (args) => ["list", "show"].includes(args[0]),
}
// Git's global options that take a separate value.
const GLOBAL_WITH_VALUE = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--exec-path",
])
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"])
const ASSIGNMENT = /^[A-Za-z_]\w*=/
const SUBSTITUTION = "\u0000" // stands in for a $(…) or `…`, whose commands are checked on their own
const LOCKS_OFF = "GIT_OPTIONAL_LOCKS=0"

/** The index of the backtick that closes the one at `open`. */
const backtickEnd = (source, open) => {
  for (let i = open + 1; i < source.length; i++) {
    if (source[i] === "\\") i++
    else if (source[i] === "`") return i
  }
  return source.length
}

/**
 * Parses shell text from `start` into commands (words, heredoc bodies), in source order; the commands of every
 * substitution are included. With `untilParen` it parses the inside of a `$(`, stops at its ")" and returns its index.
 */
export function parse(source, start = 0, untilParen = false) {
  const commands = []
  let current = { words: [], heredocs: [] }
  let word = null
  let pending = []
  let depth = 0 // subshell parentheses opened at this level
  const endWord = () => {
    if (word !== null) current.words.push(word)
    word = null
  }
  const endCommand = () => {
    endWord()
    if (current.words.length) commands.push(current)
    current = { words: [], heredocs: [] }
  }
  const substitution = (at) => {
    const inner = parse(source, at + 2, true)
    commands.push(...inner.commands)
    return inner.end
  }
  const backtick = (at) => {
    const end = backtickEnd(source, at)
    commands.push(...parse(source.slice(at + 1, end)).commands)
    return end
  }
  let i = start
  for (; i < source.length; i++) {
    const c = source[i]
    if (c === "\\" && i + 1 < source.length) {
      if (source[i + 1] !== "\n") word = (word ?? "") + source[i + 1]
      i++
    } else if (c === "'") {
      const end = source.indexOf("'", i + 1) < 0 ? source.length : source.indexOf("'", i + 1)
      word = (word ?? "") + source.slice(i + 1, end)
      i = end
    } else if (c === '"') {
      let text = ""
      let j = i + 1
      for (; j < source.length && source[j] !== '"'; j++) {
        if (source[j] === "\\" && j + 1 < source.length) {
          text += source[++j]
        } else if (source[j] === "$" && source[j + 1] === "(") {
          j = substitution(j)
          text += SUBSTITUTION
        } else if (source[j] === "`") {
          j = backtick(j)
          text += SUBSTITUTION
        } else {
          text += source[j]
        }
      }
      word = (word ?? "") + text
      i = j
    } else if (c === "$" && source[i + 1] === "(") {
      i = substitution(i)
      word = (word ?? "") + SUBSTITUTION
    } else if (c === "`") {
      i = backtick(i)
      word = (word ?? "") + SUBSTITUTION
    } else if (c === "<" && source[i + 1] === "<" && source[i + 2] !== "<") {
      // A heredoc: its body starts on the next line and belongs to this command. A quoted tag makes the body data;
      // without quotes, the shell expands $(…) and backticks in it.
      endWord()
      let j = i + 2
      const strip = source[j] === "-"
      if (strip) j++
      while (source[j] === " ") j++
      const match = /^(?:'([^']+)'|"([^"]+)"|\\?([^\s;&|()<>'"]+))/.exec(source.slice(j))
      if (match) {
        const tag = match[1] ?? match[2] ?? match[3]
        pending.push({ tag, strip, quoted: !match[3] || match[0].startsWith("\\"), owner: current })
        j += match[0].length
      }
      i = j - 1
    } else if (c === "\n") {
      endCommand()
      for (const { tag, strip, quoted, owner } of pending) {
        const lines = []
        for (;;) {
          const end = source.indexOf("\n", i + 1) < 0 ? source.length : source.indexOf("\n", i + 1)
          const line = source.slice(i + 1, end)
          i = end
          if ((strip ? line.trim() : line) === tag || i >= source.length) break
          lines.push(line)
        }
        const body = lines.join("\n")
        owner.heredocs.push(body)
        if (!quoted) commands.push(...expansions(body))
      }
      pending = []
    } else if (c === "(") {
      endCommand()
      depth++
    } else if (c === ")") {
      endCommand()
      if (depth > 0) depth--
      else if (untilParen) return { commands, end: i }
    } else if (";&|".includes(c)) {
      endCommand()
    } else if (c === "#" && word === null) {
      const end = source.indexOf("\n", i)
      i = (end < 0 ? source.length : end) - 1
    } else if (c === " " || c === "\t") {
      endWord()
    } else {
      word = (word ?? "") + c
    }
  }
  endCommand()
  return { commands, end: i }
}

/** The commands of the substitutions in text the shell expands but does not run (an unquoted heredoc body). */
function expansions(text) {
  const commands = []
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\") i++
    else if (text[i] === "$" && text[i + 1] === "(") {
      const inner = parse(text, i + 2, true)
      commands.push(...inner.commands)
      i = inner.end
    } else if (text[i] === "`") {
      const end = backtickEnd(text, i)
      commands.push(...parse(text.slice(i + 1, end)).commands)
      i = end
    }
  }
  return commands
}

/** Why a git invocation (its words after `git`) is blocked, or null. */
function gitProblem(args, startsCommand, locksOff) {
  let i = 0
  while (i < args.length && args[i].startsWith("-")) {
    if (args[i] === "--no-optional-locks") locksOff = true
    const option = args[i].split("=")[0]
    i += GLOBAL_WITH_VALUE.has(option) && !args[i].includes("=") ? 2 : 1
  }
  const sub = args[i]
  const rest = args.slice(i + 1)
  if (sub === undefined || rest.includes("--help")) return null
  const shown = `git ${[sub, ...rest].join(" ").replaceAll(SUBSTITUTION, "$(…)")}`
  const refreshes =
    sub === "status" ||
    (sub === "diff" && !rest.includes("--no-index")) ||
    (sub === "describe" && rest.some((a) => /^--(dirty|broken)/.test(a)))
  if (refreshes && !locksOff) return `${shown} (without ${LOCKS_OFF} it refreshes the index)`
  if (READ_ONLY.has(sub) || SOMETIMES[sub]?.(rest)) return null
  return WRITES.has(sub) || startsCommand ? shown : null
}

/** The first blocked git command in a shell command string, or null. */
export function check(source, exported = false) {
  for (const { words, heredocs } of parse(source).commands) {
    let start = 0
    while (start < words.length && ASSIGNMENT.test(words[start])) start++
    if (words[start] === "export" && words.includes(LOCKS_OFF)) exported = true
    for (let i = start; i < words.length; i++) {
      const name = words[i].split("/").pop()
      const inner = []
      if (SHELLS.has(name)) {
        inner.push(...heredocs)
        const flag = words.findIndex((w, j) => j > i && /^-[A-Za-z]*c[A-Za-z]*$/.test(w))
        if (flag > 0 && words[flag + 1] !== undefined) inner.push(words[flag + 1])
      } else if (name === "eval") {
        inner.push(words.slice(i + 1).join(" "))
      }
      for (const text of inner) {
        const problem = check(text, exported)
        if (problem) return problem
      }
      if (name !== "git") continue
      const locksOff = exported || words.slice(0, i).includes(LOCKS_OFF)
      const problem = gitProblem(words.slice(i + 1), i === start, locksOff)
      if (problem) return problem
    }
  }
  return null
}

const isMain = () => {
  try {
    return realpathSync(process.argv[1] ?? "") === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMain()) {
  let input = ""
  process.stdin.on("data", (chunk) => (input += chunk))
  process.stdin.on("end", () => {
    let command = ""
    try {
      command = JSON.parse(input).tool_input?.command ?? ""
    } catch {
      process.exit(0) // not a Bash payload: nothing to check
    }
    const blocked = check(command)
    if (!blocked) process.exit(0)
    process.stderr.write(
      `Blocked by the GitButler guard (CLAUDE.md "Version control", ADR-0002): \`${blocked.slice(0, 140)}\`. ` +
        `Use \`but\` for every write (gitbutler skill). Read-only git is allowed, prefixed with ${LOCKS_OFF}; ` +
        "the lists are in scripts/hooks/guard-git.mjs.\n",
    )
    process.exit(2)
  })
}
