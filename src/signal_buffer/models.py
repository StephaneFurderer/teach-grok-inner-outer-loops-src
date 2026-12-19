"""Data models for outer-loop signals (synthetic examples only)."""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import uuid4

SignalKind = Literal["bug_report", "ci_failure", "feedback"]


def _utc_now_iso() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat()


@dataclass(frozen=True)
class Signal:
    """One outer-loop event worth buffering before the inner loop acts."""

    kind: SignalKind
    message: str
    root_cause_tag: str
    id: str = field(default_factory=lambda: str(uuid4()))
    recorded_at: str = field(default_factory=_utc_now_iso)
    source: str = "synthetic"

    def to_json(self) -> str:
        return json.dumps(asdict(self), sort_keys=True)

    @classmethod
    def from_mapping(cls, data: dict[str, Any]) -> Signal:
        kind = data["kind"]
        if kind not in ("bug_report", "ci_failure", "feedback"):
            raise ValueError(f"invalid signal kind: {kind!r}")
        return cls(
            id=str(data.get("id", uuid4())),
            kind=kind,
            message=str(data["message"]),
            root_cause_tag=str(data["root_cause_tag"]),
            recorded_at=str(data.get("recorded_at", _utc_now_iso())),
            source=str(data.get("source", "synthetic")),
        )


@dataclass(frozen=True)
class SignalGroup:
    """Signals sharing a root-cause tag, ready for one inner-loop task."""

    root_cause_tag: str
    signals: tuple[Signal, ...]
    summary: str

    def to_mapping(self) -> dict[str, Any]:
        return {
            "root_cause_tag": self.root_cause_tag,
            "summary": self.summary,
            "count": len(self.signals),
            "signals": [asdict(s) for s in self.signals],
        }
