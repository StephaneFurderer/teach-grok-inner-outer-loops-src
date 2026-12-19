# teach-grok-inner-outer-loops-src

**Becoming a Baby Overlord** — a hands-on repo for [@poteto](https://github.com/poteto)-style **inner** and **outer** loops: buffer live signals, then let a coding agent work a trusted repo snapshot with proof.

This repo holds the **Signal Buffer sandbox codebase** and the **poteto markdown /teach lessons**. The companion Matt Pocock-style HTML `/teach` workspace (Lesson 0001, glossary, mission) lives in [StephaneFurderer/teach-grok-inner-outer-loops](https://github.com/StephaneFurderer/teach-grok-inner-outer-loops).

## Roadmap

| Step | Lesson | You build |
|------|--------|-----------|
| 1 | [Inner vs outer loop](lessons/01-inner-vs-outer-loop.md) | Mental model + `signal-buffer` tour |
| 2 | [Structure over prose](lessons/02-structure-over-prose.md) | `rules.yaml` + governance test |
| 3 | [Verification and proof](lessons/03-verification-and-proof.md) | `make verify` as your contract |
| 4 | [Buffering and routines](lessons/04-buffering-and-routines.md) | JSONL buffer + HTTP ingest |
| — | [Drills](lessons/drills.md) | Three exercises on this repo |

## Quickstart

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

make verify

signal-buffer ingest -f examples/synthetic_signals.jsonl
signal-buffer batch -o /tmp/inner-loop-batch.json
cat /tmp/inner-loop-batch.json
```

Optional HTTP outer loop (stdlib, no extra runtime deps):

```bash
python -m signal_buffer.http_server --port 8765
```

## Layout

```
src/signal_buffer/   CLI + JSONL buffer + grouping + stdlib HTTP
lessons/             poteto markdown /teach curriculum
rules.yaml           Machine-checkable agent rules
AGENTS.md            Short inner-loop map (read this first if you are an agent)
WEEDS.md             Buffered gardening log template
tests/               pytest, including rules enforcement
```

## Inner-loop guardrails

```bash
make lint       # ruff check + format
make typecheck  # mypy strict
make test       # pytest
make verify     # all of the above
```

Agents: read `AGENTS.md` before editing. Humans: start at `lessons/01-inner-vs-outer-loop.md`.

## License

MIT (add a LICENSE file when you fork for production use).
