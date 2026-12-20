# Lesson 01: Inner vs outer loop

Open [01-inner-vs-outer-loop.html](01-inner-vs-outer-loop.html) in the IDE browser to see the diagrams. A browser shows this Markdown file as plain text, so the `mermaid` blocks stay as source here.

You are training a **baby overlord**: a small stack that watches the world, buffers noise, and only then lets a coding agent touch the repo.

## Two clocks

The **inner loop** is the edit-compile-test cycle inside one task. It is fast. It trusts the snapshot on disk: files, tests, types.

The **outer loop** is everything that arrives while you are not in the editor: CI red, bug reports, feedback, cron jobs. It is live. It can lie, duplicate, or contradict yesterday's snapshot.

```mermaid
flowchart LR
  OL[Outer loop signals] --> BUF[Buffer]
  BUF --> IL[Inner loop agent]
  IL --> REPO[Repo snapshot]
  REPO --> VERIFY[make verify]
```

Trust hierarchy for this repo:

1. Failing `make verify` beats any chat claim of "it works."
2. A test you add beats a paragraph in `AGENTS.md`.
3. `AGENTS.md` beats a one-off instruction from last week.

## What this repo models

`signal-buffer` pretends to be the outer loop's inbox. Synthetic signals land in JSONL. You group them by `root_cause_tag` before you spawn an inner-loop fix.

```mermaid
flowchart TB
  CI[CI failure] --> INGEST[ingest]
  BUG[Bug report] --> INGEST
  FB[Feedback] --> INGEST
  INGEST --> JSONL[(signals.jsonl)]
```

Next diagram adds the handoff:

```mermaid
flowchart TB
  JSONL[(signals.jsonl)] --> GROUP[group by root_cause_tag]
  GROUP --> BATCH[batch.json]
  BATCH --> AGENT[Inner-loop coding agent]
  AGENT --> PR[PR + make verify]
```

## Try it

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
signal-buffer ingest -f examples/synthetic_signals.jsonl
signal-buffer batch
```

Read the batch JSON aloud. Each group is one inner-loop mission, not six twitchy commits.