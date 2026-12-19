"""JSONL append-only buffer for outer-loop signals."""

from __future__ import annotations

import json
from pathlib import Path

from signal_buffer.models import Signal


class SignalBuffer:
    """Append-only store backed by a JSONL file."""

    def __init__(self, path: Path) -> None:
        self._path = path

    @property
    def path(self) -> Path:
        return self._path

    def append(self, signal: Signal) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        with self._path.open("a", encoding="utf-8") as handle:
            handle.write(signal.to_json())
            handle.write("\n")

    def read_all(self) -> list[Signal]:
        if not self._path.exists():
            return []
        signals: list[Signal] = []
        with self._path.open(encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, start=1):
                stripped = line.strip()
                if not stripped:
                    continue
                try:
                    payload = json.loads(stripped)
                except json.JSONDecodeError as exc:
                    raise ValueError(f"invalid JSON on line {line_no}") from exc
                if not isinstance(payload, dict):
                    raise ValueError(f"expected object on line {line_no}")
                signals.append(Signal.from_mapping(payload))
        return signals

    def clear(self) -> None:
        if self._path.exists():
            self._path.unlink()
