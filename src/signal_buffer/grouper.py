"""Group buffered signals into inner-loop work batches."""

from __future__ import annotations

from collections import defaultdict

from signal_buffer.models import Signal, SignalGroup


def group_by_root_cause(signals: list[Signal]) -> list[SignalGroup]:
    """Cluster signals by root_cause_tag; stable sort by tag then recency."""
    buckets: dict[str, list[Signal]] = defaultdict(list)
    for signal in signals:
        buckets[signal.root_cause_tag].append(signal)

    groups: list[SignalGroup] = []
    for tag in sorted(buckets):
        bucket = sorted(buckets[tag], key=lambda s: s.recorded_at)
        kinds = {s.kind for s in bucket}
        summary = f"{len(bucket)} signal(s) for tag {tag!r} ({', '.join(sorted(kinds))})"
        groups.append(
            SignalGroup(
                root_cause_tag=tag,
                signals=tuple(bucket),
                summary=summary,
            )
        )
    return groups


def batch_payload(groups: list[SignalGroup]) -> dict[str, object]:
    return {
        "version": 1,
        "group_count": len(groups),
        "groups": [g.to_mapping() for g in groups],
    }
