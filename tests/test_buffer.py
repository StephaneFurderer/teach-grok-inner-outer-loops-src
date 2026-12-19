"""Tests for JSONL buffer behavior."""

from __future__ import annotations

from pathlib import Path

from signal_buffer.buffer import SignalBuffer
from signal_buffer.models import Signal


def test_append_and_read_roundtrip(tmp_buffer_path: Path) -> None:
    buf = SignalBuffer(tmp_buffer_path)
    first = Signal(kind="feedback", message="hello", root_cause_tag="demo")
    second = Signal(kind="ci_failure", message="red build", root_cause_tag="demo")
    buf.append(first)
    buf.append(second)
    loaded = buf.read_all()
    assert len(loaded) == 2
    assert loaded[0].message == "hello"
    assert loaded[1].kind == "ci_failure"


def test_read_empty_missing_file(tmp_buffer_path: Path) -> None:
    buf = SignalBuffer(tmp_buffer_path)
    assert buf.read_all() == []
