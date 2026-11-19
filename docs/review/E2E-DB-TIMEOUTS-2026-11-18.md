# Why fresh database connections hit the 2-second statement timeout in the full E2E run

Owner's request of 2026-11-18: "Determine why fresh database connections were encountering concurrent two-second
statement timeouts. Distinguish host resource contention, database initialization cost, connection-pool behavior,
slow queries, lock contention and test fixture interference. Do not increase global timeouts blindly."

## The symptom (full E2E on main `867e70fb`, 2026-11-15, 19:34–20:02 UTC)

Two tests failed with no shop cards. The server log had `Scope counts failed: Connection terminated due to
connection timeout` and `Search failed: Query read timeout`. The database log had four `canceling statement due to
statement timeout` at 19:53:17 UTC, within 0.7 s, on four backends with consecutive process ids: four connections
opened at once, each cancelled on its first search statement. The host's 15-minute load average was near 30.

## Measurements (2026-11-18, Node 24.14.1, local stack, `docs/review/evidence/e2e-db/cold.mjs`)

Each of 20 rounds opens a new connection as `atlas_public`, then runs Explore's Ghent search five times
(`search_shops`, the statement the failures cancelled). Host load average at the time: 5.9 / 11.3 / 15.9.

| Step | p50 | p95 | max |
|---|---|---|---|
| Connect (new backend) | 4.5 ms | 8.3 ms | 8.3 ms |
| First search on the new backend | 14.9 ms | 25.2 ms | 25.2 ms |
| Second search | 1.9 ms | 2.4 ms | 2.4 ms |
| Warm searches | 1.5 ms | 2.0 ms | 3.2 ms |

Host: 18 CPUs; Docker's VM: 9 CPUs and 8 GB, shared by about 20 containers of other projects (PREPTA, Ella), one of
them using about two CPUs at the time.

## Each candidate cause

| Candidate | Evidence | Verdict |
|---|---|---|
| Slow queries | Warm search 1.5 ms (p50). The failing run's database log holds only the four cancellations, all of the normally fast search; runs with `log_min_duration_statement = 200` (2026-11-15 18:20 UTC, and both runs of 2026-11-18/19) logged no slow statement, but none of them failed | Not indicated; not logged in the failing run itself |
| Lock contention | The failing statements are reads under MVCC, which take no conflicting lock; runs with `log_lock_waits = on` logged no wait, but none of them failed | Not indicated; not logged in the failing run itself |
| Database initialisation cost | A new backend's first search costs about 10× a warm one (PostGIS and catalogue loading, SQL-function planning): 15–25 ms. Alone it is two orders of magnitude below 2 s | Real, but small: it is the work that gets stretched |
| Connection-pool behaviour | `pg.Pool` closes a connection after 10 s idle (its default), so bursts after a pause open several new backends at once (the four consecutive pids), and each pays the cold cost at the same moment | An amplifier: it decides *when* cold work happens, and that it happens four at a time |
| Test fixture interference | The failing tests read only; fixtures write through a separate admin pool; the same tests pass alone (10 of 10, 2026-11-15). Interference that shows only inside a full run is not excluded by this | Not indicated |
| Host resource contention | Load near 30 on 18 host CPUs at the failure, with the Docker VM's 9 CPUs shared by other projects' containers; turning 15–25 ms into more than 2,000 ms needs about a hundredfold slowdown; the probes ran at load ≤ 16 and two full runs at load ≤ 10 had no timeout | **Most likely cause, by elimination; not reproduced at the failing load** |

**Conclusion (most likely, not reproduced):** the timeouts are CPU starvation of the shared Docker VM, hitting the moment the pool opened several
cold backends at once. No query, lock or fixture is slow. No timeout was changed: the 2-second limits are the
product's contract (ADR-0007 F8: an unreachable or stalled database must give Proxy's 503 at once).

## What changed, and what was not changed

- **Monitoring (ticket 66):** every statement over 500 ms on any pooled connection is now reported as `db_slow` with
  its role and duration, and an idle connection's error as `db_client_error`. In production these show a cold or
  overloaded database before it reaches the 2-second limit.
- **Hosted check (LAUNCH-CHECKLIST G step 9):** time a first search on fresh connections against the hosted database,
  including after the compute suspended.
- **Not changed:** the statement, query and connect timeouts; the pool's idle timeout (a test-environment symptom is not
  a reason to hold production connections longer; revisit with the hosted measurement).
- **Isolation:** the PREPTA and Ella containers were not touched. The final regression ran when host load was lowest,
  with one worker, with slow-statement and lock-wait logging on and the host load sampled; its results follow.

## The final regression's diagnostics (main `db727d30`, 2026-11-18 17:01–17:30 UTC, one worker)

Settings for the run: `log_min_duration_statement = 200`, `log_lock_waits = on`; the host's load average sampled every
15 s (196 samples) and the three busiest containers every minute.

| Measure | Result |
|---|---|
| Host load average (1 minute) | 3.2 to 6.8 |
| Statements over 200 ms | 0 |
| Lock waits | 0 |
| Statements cancelled by the timeout | 0 |
| Database errors | 1, expected: `decide_report` refusing the malicious correction that `report-publishing.spec` sends |
| New connections (`pg_stat_database.sessions`) | 3,556 in 29 minutes, the app's pools and the tests' own pools together |
| E2E result | 1,670 passed, 3 failed, 1,213 skipped by the projects' guards; the 3 failures are not database timeouts (below) |

At low host load not one statement came near the limit, and the pools opened about two connections a second without
a single cancellation. This is consistent with the conclusion above: the timeouts of 2026-11-15 needed a starved
Docker VM.

The 3 failures were in the publishing project and are a different problem: after a second change to the same listing
within a few seconds, the profile still showed the first change. They pass alone (`--project=publishing --no-deps`: 14
passed; the three, repeated 5 times: 15 passed). See STATUS 2026-11-18 and ticket 102.

A second full run on the same tree (2026-11-19 09:07–09:36 UTC, host load 2.6–10.3): 1,673 passed, 0 failed; again
no statement over 200 ms, no lock wait, no cancellation; 1,919 new connections. The logging settings were reset to
their defaults afterwards.

Run 1 opened 3,556 new connections and run 2 1,919 for the same suite; the counter includes the tests' own pools and
every other client of the local database, and the difference is not explained.
