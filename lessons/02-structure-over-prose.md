# Lesson 02: Structure over prose

Open [02-structure-over-prose.html](02-structure-over-prose.html) in the IDE browser to see the diagrams. A browser shows this Markdown file as plain text, so the `mermaid` blocks stay as source here.

Agents love to write essays. Gardens love structure. When you correct the same mistake twice, stop typing and add a check.

## The promotion ladder

```mermaid
flowchart TD
  A[One-off fix in chat] --> B[Repeat correction]
  B --> C[Lint or type rule]
  C --> D[Test that fails before the fix]
```

This repo keeps prose thin on purpose:

- `rules.yaml` lists what matters.
- `tests/test_rules_enforced.py` proves every rule is real.

A rule is either:

- a **`check`** command (`make lint`, `make verify`, ...), or
- **`prose: true`** with a `prose_reason` when automation cannot see it (e.g. "no real user data").

```mermaid
flowchart LR
  R[rules.yaml] --> T[test_rules_enforced.py]
  T --> OK[CI green]
```

## Pruning prose in AGENTS.md

`AGENTS.md` should fit on one screen. If a section grows past that, split it:

- Move enforceable text into `rules.yaml`.
- Move tutorial text into `lessons/`.
- Delete duplicate reminders.

## Exercise mindset

When CI catches something new, ask: "Could Ruff, mypy, or pytest own this forever?" If yes, wire it before you merge.

Run the governance test:

```bash
pytest tests/test_rules_enforced.py -v
```