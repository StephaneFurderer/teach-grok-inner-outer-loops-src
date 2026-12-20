# Lesson 03: Verification and proof

Open [03-verification-and-proof.html](03-verification-and-proof.html) in the IDE browser to see the diagrams. A browser shows this Markdown file as plain text, so the `mermaid` blocks stay as source here.

The inner loop's job is not to sound confident. It is to leave **proof** that is faster to review than a raw diff.

## Self-verifying loop

```mermaid
flowchart LR
  CHANGE[Code change] --> VERIFY[make verify]
  VERIFY -->|pass| PROOF[Logs + tests in PR]
  VERIFY -->|fail| FIX[Fix root cause]
  FIX --> CHANGE
```

`make verify` here means:

- `make lint` (Ruff)
- `make typecheck` (mypy strict)
- `make test` (pytest, including rules governance)

That stack is your minimum **verification skill** for Python inner loops. Wrap it in a Cursor skill later; the commands stay the same.

## Proof beats narration

Reviewers skim. Give them:

| Artifact | Why it is fast to trust |
|----------|-------------------------|
| CI green on `make verify` | Reproducible on any machine |
| Pasted command output in the PR | Shows you ran it locally |
| Focused test for the bug | States the contract |

```mermaid
sequenceDiagram
  participant Agent as Inner-loop agent
  participant Make as make verify
  participant PR as Pull request
  Agent->>Make: run locally
  Make-->>Agent: exit 0 + logs
  Agent->>PR: attach outputs
```

A diff says what changed. Proof says why it is safe.

## Smoke the sandbox

After unit tests, touch the real CLI on synthetic data:

```bash
rm -f data/signals.jsonl
signal-buffer ingest -f examples/synthetic_signals.jsonl
signal-buffer batch -o /tmp/batch.json
```

If batch JSON groups by tag, the outer-to-inner handoff still works.