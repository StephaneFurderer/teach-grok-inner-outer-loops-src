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
python -m signal_buffer.http_server --port 8765   # local default: 127.0.0.1:8765
PORT=8765 python -m signal_buffer.http_server     # hosted: binds 0.0.0.0 unless HOST is set
```

Then open <http://127.0.0.1:8765/> for the **interactive learning UI**: a clickable two-loop map, a live Signal Buffer playground (seed, inject, clear, inspect batch JSON) and the trust ladder with a "Run inner-loop checks" button that runs real ruff, mypy and pytest. It is a prototype with three layouts; flip between them with the floating bottom bar, the ←/→ keys, or `?variant=A|B|C` (A Loop Map, B Guided Story, C Live Workbench). Keep it on `127.0.0.1`: the page can run the checks on this machine.

## Layout

```
src/signal_buffer/   CLI + JSONL buffer + grouping + stdlib HTTP
lessons/             poteto markdown /teach curriculum, plus HTML pages for the IDE browser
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

To see the lesson diagrams in the IDE browser, open the HTML pages. A browser shows a `.md` file as plain text, so Mermaid stays as source there.

```bash
open lessons/01-inner-vs-outer-loop.html
```

Start at [`lessons/index.html`](lessons/index.html) for the four diagram pages.

## License

MIT (add a LICENSE file when you fork for production use).
