"""CLI for ingesting signals and emitting inner-loop batches."""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path

from signal_buffer.buffer import SignalBuffer
from signal_buffer.grouper import batch_payload, group_by_root_cause
from signal_buffer.models import Signal

DEFAULT_BUFFER = Path("data/signals.jsonl")


def _ingest_file(buffer: SignalBuffer, source: Path) -> int:
    count = 0
    with source.open(encoding="utf-8") as handle:
        for line in handle:
            stripped = line.strip()
            if not stripped:
                continue
            payload = json.loads(stripped)
            if not isinstance(payload, dict):
                raise ValueError("each JSONL line must be an object")
            signal = Signal.from_mapping(payload)
            buffer.append(signal)
            count += 1
    return count


def cmd_ingest(args: argparse.Namespace) -> int:
    buffer = SignalBuffer(Path(args.buffer))
    if args.file:
        added = _ingest_file(buffer, Path(args.file))
    else:
        added = 0
        for line in sys.stdin:
            stripped = line.strip()
            if not stripped:
                continue
            payload = json.loads(stripped)
            if not isinstance(payload, dict):
                raise ValueError("stdin JSONL lines must be objects")
            buffer.append(Signal.from_mapping(payload))
            added += 1
    print(json.dumps({"ingested": added, "buffer": str(buffer.path)}))
    return 0


def cmd_batch(args: argparse.Namespace) -> int:
    buffer = SignalBuffer(Path(args.buffer))
    signals = buffer.read_all()
    groups = group_by_root_cause(signals)
    payload = batch_payload(groups)
    out = Path(args.out) if args.out else None
    text = json.dumps(payload, indent=2, sort_keys=True)
    if out:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text + "\n", encoding="utf-8")
        print(json.dumps({"wrote": str(out), "groups": len(groups)}))
    else:
        print(text)
    return 0


def cmd_show(args: argparse.Namespace) -> int:
    buffer = SignalBuffer(Path(args.buffer))
    signals = buffer.read_all()
    print(json.dumps({"count": len(signals), "signals": [asdict(s) for s in signals]}, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="signal-buffer",
        description="Buffer outer-loop signals and batch them for inner-loop agents.",
    )
    buffer_parent = argparse.ArgumentParser(add_help=False)
    buffer_parent.add_argument(
        "--buffer",
        default=str(DEFAULT_BUFFER),
        help=f"JSONL buffer path (default: {DEFAULT_BUFFER})",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    ingest = sub.add_parser(
        "ingest",
        parents=[buffer_parent],
        help="Append signals from a JSONL file or stdin",
    )
    ingest.add_argument("--file", "-f", help="JSONL file of signal objects")
    ingest.set_defaults(func=cmd_ingest)

    batch = sub.add_parser(
        "batch",
        parents=[buffer_parent],
        help="Group buffered signals into an inner-loop batch",
    )
    batch.add_argument("--out", "-o", help="Write batch JSON to this path")
    batch.set_defaults(func=cmd_batch)

    show = sub.add_parser(
        "show",
        parents=[buffer_parent],
        help="Print raw buffered signals",
    )
    show.set_defaults(func=cmd_show)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
