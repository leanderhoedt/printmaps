/** The first blocked git command in a shell command string, or null (guard-git.mjs). */
export function check(source: string, exported?: boolean): string | null
/** Parses shell text into commands (words and heredoc bodies), substitutions included. */
export function parse(
  source: string,
  start?: number,
  untilParen?: boolean,
): { commands: { words: string[]; heredocs: string[] }[]; end: number }
