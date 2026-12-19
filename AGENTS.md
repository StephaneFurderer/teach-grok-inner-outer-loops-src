# AGENTS.md

Short guardrails for inner-loop coding agents working in this repo.

## Trust hierarchy

1. **Verification** (`make verify`) beats prose in chat.
2. **`rules.yaml`** beats long prompt essays. If you repeat a correction twice, promote it to a check.
3. **`AGENTS.md`** is the map, not the law. Law lives in lints, types, and tests.

## Workflow

- Branch: `cursor/<topic>-92a7` (or your agent's branch convention).
- Before a PR: `make verify` must pass.
- Keep diffs lean. Fix root causes, not symptoms.
- Use **synthetic** signals only (`examples/synthetic_signals.jsonl`). No real user data or secrets.

## Signal Buffer (outer loop demo)

```bash
pip install -e ".[dev]"
signal-buffer ingest -f examples/synthetic_signals.jsonl
signal-buffer batch -o /tmp/inner-loop-batch.json
python -m signal_buffer.http_server --port 8765
```

Buffered JSONL lives under `data/` (gitignored). Batches group by `root_cause_tag` for inner-loop tasks.

## Gardening

Log recurring weeds in `WEEDS.md` during buffered outer-loop passes. Close the loop with a test or lint rule when possible.

## Companion /teach repo

- HTML `/teach` workspace (Pocock-style lessons, mission, glossary, learning records): https://github.com/StephaneFurderer/teach-grok-inner-outer-loops
- Keep this repo focused on the Signal Buffer app, guardrails, tests, and the poteto markdown lessons (`lessons/01`–`04`, `lessons/drills.md`).
