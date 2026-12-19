"""CLI integration tests."""

from __future__ import annotations

import json
from pathlib import Path

from signal_buffer.cli import main


def test_ingest_and_batch(tmp_path: Path) -> None:
    buffer = tmp_path / "buf.jsonl"
    examples = Path(__file__).resolve().parents[1] / "examples" / "synthetic_signals.jsonl"
    assert main(["ingest", "--buffer", str(buffer), "--file", str(examples)]) == 0
    out = tmp_path / "batch.json"
    assert main(["batch", "--buffer", str(buffer), "--out", str(out)]) == 0
    payload = json.loads(out.read_text(encoding="utf-8"))
    assert payload["group_count"] >= 3
    tags = {g["root_cause_tag"] for g in payload["groups"]}
    assert "cli-edge-cases" in tags
