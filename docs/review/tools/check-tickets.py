#!/usr/bin/env python3
"""Consistency check for the local Markdown ticket backlog (.scratch/atlas-v1). The ticket files are the only source.

Checks: contiguous numbering and matching titles; required header lines and sections; blockers exist and form no cycle
(01–78 were numbered in dependency order; later tickets may block earlier ones); P0 depends only on P0; P1/P2 give a documented reason and P2 stays untriaged; every
MUST FR in the spec appears in a P0 ticket; the launch gate (ticket 68, Gate C) depends on every other P0 ticket; the
generated sections of spec.md match the tickets.
Usage: python3 docs/review/tools/check-tickets.py [--write]   (--write regenerates spec.md's generated sections)
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
BACKLOG = ROOT / ".scratch/atlas-v1"
# Triage roles (docs/agents/triage-labels.md) plus the lifecycle defined in spec.md §6.
STATUSES = {"needs-triage", "needs-info", "ready-for-agent", "ready-for-human", "wontfix", "in-progress", "blocked", "done"}
SECTIONS = ["**What to build:**", "**Demo:**", "## Boundaries", "## Acceptance criteria", "## Verification",
            "## Definition of done", "## Comments"]
LAUNCH_GATE = 68
MILESTONES = {"A": "A · Technical foundation", "B": "B · Discoverable atlas", "C": "C · Organic distribution",
              "D": "D · Shop participation", "E": "E · Launch readiness"}


def line(text, key):
    """The value of a `**Key:** value` header line (whole line)."""
    m = re.search(rf"^\*\*{key}:\*\* (.+)$", text, re.M)
    return m.group(1).strip() if m else ""


def load():
    tickets, errors = {}, []
    for f in sorted((BACKLOG / "issues").glob("*.md")):
        m = re.match(r"(\d{2,3})-[a-z0-9-]+\.md$", f.name)
        if not m:
            errors.append(f"{f.name}: name must be NN-slug.md or NNN-slug.md")
            continue
        n, text = int(m.group(1)), f.read_text()
        title = re.match(rf"# {n:02d}: (.+)", text)
        head = line(text, "Priority")
        t = {
            "title": title.group(1).strip() if title else "",
            "pri": head.split(" · ")[0],
            "mil": (re.search(r"\*\*Milestone:\*\* ([A-E])", text) or [None, ""])[1],
            "size": (re.search(r"\*\*Size:\*\* ([SML])\b", text) or [None, ""])[1],
            "status": line(text, "Status"),
            "blocked": sorted({int(b) for b in re.findall(r"\b(\d{2,3})\b", line(text, "Blocked by"))}),
            "sources": line(text, "Sources"),
            "why": line(text, f"Why {head.split(' · ')[0]}") if head.startswith(("P1", "P2")) else "",
        }
        if not title:
            errors.append(f"{f.name}: title must start with '# {n:02d}: '")
        for key, ok in (("priority", t["pri"] in ("P0", "P1", "P2")), ("milestone", t["mil"] in MILESTONES),
                        ("size", t["size"] in ("S", "M", "L")), ("status", t["status"] in STATUSES),
                        ("sources", bool(t["sources"])), ("Blocked by line", "**Blocked by:**" in text)):
            if not ok:
                errors.append(f"{f.name}: {key} missing or invalid")
        errors += [f"{f.name}: missing {s}" for s in SECTIONS if s not in text]
        if t["pri"] in ("P1", "P2") and not t["why"]:
            errors.append(f"{f.name}: {t['pri']} needs a documented reason")
        if t["pri"] == "P2" and t["status"] not in ("needs-triage", "wontfix"):
            errors.append(f"{f.name}: P2 stays needs-triage (or wontfix) until it is re-prioritised")
        tickets[n] = t
    return tickets, errors


def ancestors(tickets, n, memo):
    if n not in memo:
        memo[n] = set()
        for b in tickets[n]["blocked"]:
            if b in tickets:
                memo[n] |= {b} | ancestors(tickets, b, memo)
    return memo[n]


def num(ns):
    return ", ".join(f"{n:02d}" for n in ns) or "—"


def short(title):
    s = re.split(r"[:(]", title)[0].strip()
    return s if len(s) <= 34 else s[:33].rsplit(" ", 1)[0] + "…"


def generated(tickets, must):
    p0 = [n for n in sorted(tickets) if tickets[n]["pri"] == "P0"]
    count = {p: [n for n in tickets if tickets[n]["pri"] == p] for p in ("P0", "P1", "P2")}
    sizes = {p: {s: sum(tickets[n]["size"] == s for n in count[p]) for s in "SML"} for p in count}
    meaning = {"P0": "Every MUST requirement of spec v1.3, plus the owner's marketing essentials (D-033). Required for launch.",
               "P1": "Optional enhancements, each with a documented reason (§5)",
               "P2": "Post-launch, status `needs-triage`, each with a documented reason (§5)"}
    out = {"counts": "| Priority | Meaning | Tickets | Sizes |\n|---|---|---|---|\n" + "\n".join(
        f"| **{p}** | {meaning[p]} | {len(count[p])} | {sizes[p]['S']} S · {sizes[p]['M']} M · {sizes[p]['L']} L |" for p in count)}
    out["milestones"] = "| Milestone | P0 tickets | P1 / P2 |\n|---|---|---|\n" + "\n".join(
        f"| {MILESTONES[m]} | {num([n for n in p0 if tickets[n]['mil'] == m])} | "
        f"{num([n for n in sorted(tickets) if tickets[n]['pri'] != 'P0' and tickets[n]['mil'] == m])} |" for m in MILESTONES)
    graph = ["```mermaid", "flowchart TD"]
    for m in MILESTONES:
        graph.append(f'  subgraph M{m}["{MILESTONES[m]}"]')
        graph += [f'    T{n:02d}["{n:02d} {short(tickets[n]["title"])}"]' for n in p0 if tickets[n]["mil"] == m]
        graph.append("  end")
    graph += [f"  T{b:02d} --> T{n:02d}" for n in p0 for b in tickets[n]["blocked"]] + ["```"]
    out["graph"] = "\n".join(graph)
    wave, best = {}, {}
    for n in p0:
        ok = [b for b in tickets[n]["blocked"] if b in wave]  # invalid edges are reported by main(), not here
        wave[n] = 1 + max((wave[b] for b in ok), default=0)
        prev = max(ok, key=lambda b: best[b][0], default=None)
        best[n] = ((best[prev][0] if prev else 0) + 1, prev)
    end, chain = max(best, key=lambda n: best[n][0]), []
    while end:
        chain.append(end)
        end = best[end][1]
    rows = "\n".join(f"| {w} | {num(sorted(n for n in p0 if wave[n] == w))} |" for w in sorted(set(wave.values())))
    out["waves"] = (f"| Wave | Tickets |\n|---|---|\n{rows}\n\n"
                    f"- **Critical path ({len(chain)} tickets):** {' → '.join(f'{n:02d}' for n in reversed(chain))}.")
    for p in count:
        out[f"inventory-{p}"] = "| # | Ticket | Milestone | Size | Status | Blocked by |\n|---|---|---|---|---|---|\n" + "\n".join(
            f"| {n:02d} | {tickets[n]['title']} | {tickets[n]['mil']} | {tickets[n]['size']} | {tickets[n]['status']} | "
            f"{num(tickets[n]['blocked'])} |" for n in sorted(count[p]))
    out["why"] = "| # | Ticket | Documented reason |\n|---|---|---|\n" + "\n".join(
        f"| {n:02d} | {tickets[n]['title']} | {tickets[n]['why']} |" for n in sorted(tickets) if tickets[n]["pri"] != "P0")
    cover = {fr: [n for n in p0 if re.search(rf"FR-{fr:03d}\b", tickets[n]["sources"])] for fr in must}
    out["matrix"] = "| FR | P0 tickets |\n|---|---|\n" + "\n".join(f"| FR-{fr:03d} | {num(ns)} |" for fr, ns in cover.items())
    return out, cover


def main():
    tickets, errors = load()
    if sorted(tickets) != list(range(1, len(tickets) + 1)):
        errors.append(f"numbering is not contiguous from 01: {sorted(tickets)}")
    for n, t in tickets.items():
        for b in t["blocked"]:
            if b not in tickets:
                errors.append(f"{n:02d}: blocked by missing ticket {b:02d}")
            elif b == n or n in ancestors(tickets, b, {}):
                # Tickets added later (79 on) may block earlier ones, so the rule is "no cycle", not number order.
                errors.append(f"{n:02d}: blocked by {b:02d}, which depends on it (cycle)")
            elif t["pri"] == "P0" and tickets[b]["pri"] != "P0":
                errors.append(f"{n:02d}: P0 depends on {tickets[b]['pri']} ticket {b:02d}")
    p0 = [n for n in sorted(tickets) if tickets[n]["pri"] == "P0"]
    if p0:
        memo, gate = {}, LAUNCH_GATE  # Gate C; tickets added later (the Neon migration, 79 on) are numbered after it
        missing = [n for n in p0 if n != gate and n not in ancestors(tickets, gate, memo)]
        errors += [f"{n:02d} is P0 but the launch gate {gate:02d} does not depend on it" for n in missing]

    spec_text = (ROOT / "docs/01-PRODUCT-SPEC.md").read_text()
    must = sorted({int(x) for x in re.findall(r"\*\*FR-0(\d\d) MUST", spec_text)})
    blocks, cover = generated(tickets, must)
    errors += [f"FR-{fr:03d} (MUST) is not covered by any P0 ticket" for fr, ns in cover.items() if not ns]

    spec_path = BACKLOG / "spec.md"
    spec = spec_path.read_text()
    write = "--write" in sys.argv
    for name, body in blocks.items():
        # The section body ends with a newline; an empty section is the two markers on consecutive lines.
        m = re.search(rf"<!-- generated: {name} -->\n(.*?)<!-- /generated -->", spec, re.S)
        if not m:
            errors.append(f"spec.md has no generated section '{name}'")
        elif m.group(1) != body + "\n":
            if write:
                spec = spec[: m.start(1)] + body + "\n" + spec[m.end(1):]
            else:
                errors.append(f"spec.md section '{name}' is out of date (run with --write)")
    if write:
        spec_path.write_text(spec)

    counts = {p: sum(t["pri"] == p for t in tickets.values()) for p in ("P0", "P1", "P2")}
    print(f"tickets: {len(tickets)} {counts}; MUST FRs: {len(must)}, covered by P0: {sum(bool(ns) for ns in cover.values())}")
    for e in errors:
        print("ERROR", e)
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
