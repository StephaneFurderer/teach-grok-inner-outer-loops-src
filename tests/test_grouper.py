"""Tests for root-cause grouping."""

from __future__ import annotations

from signal_buffer.grouper import batch_payload, group_by_root_cause
from signal_buffer.models import Signal


def test_groups_sorted_by_tag() -> None:
    signals = [
        Signal(kind="bug_report", message="a", root_cause_tag="zebra"),
        Signal(kind="feedback", message="b", root_cause_tag="alpha"),
        Signal(kind="ci_failure", message="c", root_cause_tag="alpha"),
    ]
    groups = group_by_root_cause(signals)
    assert [g.root_cause_tag for g in groups] == ["alpha", "zebra"]
    assert len(groups[0].signals) == 2
    payload = batch_payload(groups)
    assert payload["group_count"] == 2
