# Lesson 04: Buffering and routines

Open [04-buffering-and-routines.html](04-buffering-and-routines.html) in the IDE browser to see the diagrams. A browser shows this Markdown file as plain text, so the `mermaid` blocks stay as source here.

Reactive agents burn tokens fixing the first loud signal. Overlords **buffer**, then batch.

## Buffer first

```mermaid
flowchart TD
  S1[Signal 1] --> Q[Queue / JSONL]
  S2[Signal 2] --> Q
  S3[Signal 3] --> Q
  Q --> WAIT[Wait for threshold or schedule]
  WAIT --> BATCH[One inner-loop task per tag]
```

`data/signals.jsonl` in this repo is that queue. `signal-buffer batch` is the scheduler's output.

## Event-driven outer loop

Later you wire real sources (CI webhook, issue label, cron). The shape stays the same:

```mermaid
flowchart LR
  EVT[Event] --> INGEST[POST /signals or CLI ingest]
  INGEST --> JSONL[(buffer)]
  CRON[cron or manual] --> BATCH[batch]
  BATCH --> AGENT[Agent run]
```

The stdlib server is intentionally boring:

```bash
python -m signal_buffer.http_server --port 8765
curl -s http://127.0.0.1:8765/health
```

## Earn autonomy in stages

| Stage | Outer loop | Inner loop |
|-------|------------|------------|
| 1 | Human files every signal | Agent only on explicit `@` |
| 2 | Buffered `WEEDS.md` + JSONL | Agent fixes one tag per PR |
| 3 | CI / webhooks ingest | Agent runs `make verify` + smoke |
| 4 | Scheduled gardening | Agent proposes rules.yaml updates |

Skipping stages buys fake speed. You merge noise and lose trust.

Use `WEEDS.md` during stage 2. Promote repeating tags to drills in `lessons/drills.md`.