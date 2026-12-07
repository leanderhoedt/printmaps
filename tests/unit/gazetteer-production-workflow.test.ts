import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

// The production load's safety properties (docs/GAZETTEER.md "Production load", D-084 §5), read from the workflow
// file: a change that weakens one fails here, before a reviewer has to notice it.
type Step = {
  name?: string
  uses?: string
  run?: string
  if?: string
  id?: string
  env?: Record<string, string>
  with?: Record<string, unknown>
}
type Job = {
  needs?: string
  if?: string
  environment?: string
  "timeout-minutes"?: number
  env?: Record<string, string>
  steps: Step[]
}
const FILE = ".github/workflows/gazetteer-production.yml"
const text = readFileSync(FILE, "utf8")
const workflow = parse(text) as {
  on: Record<string, unknown>
  permissions: Record<string, string>
  concurrency: { group: string; "cancel-in-progress": boolean }
  jobs: Record<string, Job>
}
const SECRET = "secrets.GAZETTEER_LOADER_DATABASE_URL"

describe("the production gazetteer workflow", () => {
  const { "dry-run": dryRun, apply } = workflow.jobs

  it("runs on a manual dispatch only, with read-only contents and one load at a time", () => {
    expect(Object.keys(workflow.on)).toEqual(["workflow_dispatch"])
    expect(workflow.permissions).toEqual({ contents: "read" })
    expect(workflow.concurrency).toEqual({
      group: "gazetteer-production",
      "cancel-in-progress": false,
    })
    expect(Object.keys(workflow.jobs)).toEqual(["dry-run", "apply"])
    for (const job of [dryRun!, apply!]) expect(job["timeout-minutes"]).toBeGreaterThan(0)
  })

  it("pins every action to a commit SHA", () => {
    const uses = Object.values(workflow.jobs).flatMap((j) => j.steps.flatMap((s) => s.uses ?? []))
    expect(uses.length).toBeGreaterThan(5)
    for (const u of uses) expect(u, u).toMatch(/^[\w-]+\/[\w-]+@[0-9a-f]{40}$/)
  })

  it("refuses to run from any ref but main, in both jobs, before anything else", () => {
    for (const job of [dryRun!, apply!]) {
      expect(job.steps[0]!.run).toContain('[ "$GITHUB_REF" = "refs/heads/main" ]')
      expect(job.steps[0]!.run).toContain("exit 1")
    }
    expect(apply!.if).toBe("github.ref == 'refs/heads/main'")
  })

  it("puts no expression into a script, and keeps no token in a checkout", () => {
    for (const job of [dryRun!, apply!]) {
      for (const s of job.steps) expect(s.run ?? "", s.name).not.toContain("${{")
      const checkouts = job.steps.filter((s) => s.uses?.startsWith("actions/checkout@"))
      expect(checkouts).toHaveLength(1)
      expect(checkouts[0]!.with).toEqual({ "persist-credentials": false })
    }
  })

  it("checks the methodology page's credits first, in both jobs: before the database, a download or any upload", () => {
    for (const job of [dryRun!, apply!]) {
      const at = (match: (s: Step) => boolean) => job.steps.findIndex(match)
      const credits = at((s) => s.run === "pnpm gazetteer credits $COUNTRIES")
      expect(credits).toBeGreaterThan(at((s) => s.run === "pnpm install --frozen-lockfile"))
      const later = job.steps.filter(
        (s, i) =>
          i > 0 &&
          (s.uses?.startsWith("actions/download-artifact@") ||
            s.uses?.startsWith("actions/upload-artifact@") ||
            s.run?.includes("docker compose up") ||
            s.run?.includes("curl") ||
            JSON.stringify(s.env ?? {}).includes(SECRET)),
      )
      expect(later.length).toBeGreaterThan(0)
      for (const s of later) expect(job.steps.indexOf(s), s.name ?? s.uses).toBeGreaterThan(credits)
    }
  })

  it("gates only the apply job behind the owner's environment, after the dry run", () => {
    expect(dryRun!.environment).toBeUndefined()
    expect(apply!.environment).toBe("gazetteer-production")
    expect(apply!.needs).toBe("dry-run")
  })

  it("lets the secret into two steps' env only, never a command line, a file or an echo", () => {
    expect(text.split(SECRET)).toHaveLength(3) // twice, as a step's env value
    const stepsWithSecret = Object.values(workflow.jobs).flatMap((j) =>
      j.steps.filter((s) => JSON.stringify(s.env ?? {}).includes(SECRET)),
    )
    expect(stepsWithSecret.map((s) => s.name?.split(" (")[0])).toEqual([
      "Production dry run",
      "Apply",
    ])
    for (const s of stepsWithSecret) {
      expect(s.env).toEqual({ DATABASE_URL_LOADER: `\${{ ${SECRET} }}` })
      expect(s.run).toMatch(/^set \+x\n/)
    }
    expect(JSON.stringify(dryRun)).not.toContain("DATABASE_URL_LOADER") // the disposable database has its own
    for (const s of apply!.steps) {
      expect(s.run ?? "", s.name).not.toMatch(/echo[^\n]*DATABASE_URL|DATABASE_URL[^\n]*>/)
      expect(s.run ?? "", s.name).not.toContain("env.local")
    }
  })

  it("applies the dry run's own files, checked, and never downloads a source again", () => {
    const runs = apply!.steps.map((s) => s.run ?? "").join("\n")
    expect(apply!.steps.some((s) => s.uses?.startsWith("actions/download-artifact@"))).toBe(true)
    expect(runs).not.toMatch(/curl|gazetteer files/)
    expect(runs).toContain("sha256sum --check")
    const gazetteer = runs.split("\n").filter((l) => l.includes("pnpm gazetteer"))
    expect(gazetteer.map((l) => l.trim().split(" ")[2])).toEqual([
      "credits",
      "dry-run",
      "compare",
      "apply",
    ])
    for (const line of gazetteer.filter((l) => /gazetteer (dry-run|apply) /.test(l)))
      expect(line).toContain('--expect-checksums "$RUNNER_TEMP/handoff/report.json"')
  })

  it("uploads only after the report held no connection text", () => {
    for (const job of [dryRun!, apply!]) {
      const uploads = job.steps.filter((s) => s.uses?.startsWith("actions/upload-artifact@"))
      expect(uploads).toHaveLength(1)
      expect(uploads[0]!.if).toBe("always() && steps.credentials.outcome == 'success'")
      expect(job.steps.find((s) => s.id === "credentials")!.run).toContain("postgres(ql)?://")
    }
  })
})
