# Drills

Three hands-on exercises on this repo. Do them in order.

## Drill 1: Create a verification skill

Goal: package `make verify` as a reusable Cursor skill for your machine.

1. Run `make verify` locally and save the full terminal output.
2. Create a skill file (name it `prove-it-works` or match your stack) that tells an agent to run, in order: `make lint`, `make typecheck`, `make test`.
3. Add one sentence: "Paste command outputs into the PR body when the user asked for proof."
4. Use the skill on a tiny docs-only change in `lessons/` and confirm the agent still runs Python checks when code did not change (it should; cheap insurance).

Success: skill exists, you invoked it once, CI still passes.

## Drill 2: Buffered gardening pass

Goal: practice outer-loop buffering without fixing.

1. Open `WEEDS.md` and add at least three synthetic weeds (mixed kinds: `ci_failure`, `feedback`, `bug_report`).
2. Give each row a `root_cause_tag`. Repeat one tag on purpose.
3. Convert the table mentally into JSONL lines (do not commit real PII).
4. Run `signal-buffer ingest` with a scratch file you create under `/tmp/`.
5. Run `signal-buffer batch` and verify duplicate tags collapsed into one group.

Success: one batch group for the repeated tag, `WEEDS.md` updated.

## Drill 3: Event-driven outer-loop routine

Goal: ingest via HTTP, then batch on a schedule (manual trigger is fine).

1. Start `python -m signal_buffer.http_server --buffer data/drill.jsonl --port 8765`.
2. `POST` two synthetic signals with the same `root_cause_tag` using `curl`.
3. `GET /batch` and confirm count equals two inside one group.
4. Write a three-line "routine" doc in your notes: trigger (webhook/cron), buffer path, batch command for the inner-loop agent.

Success: HTTP ingest works, batch JSON is ready to paste into an agent prompt.

Optional stretch: add a GitHub Action workflow_dispatch that runs `make verify` and appends a synthetic `ci_failure` line to a buffer artifact. Keep it synthetic.