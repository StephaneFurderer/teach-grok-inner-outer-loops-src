"""Ensure rules.yaml governance stays wired to real checks."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

RULES_PATH = Path(__file__).resolve().parents[1] / "rules.yaml"


def _load_rules() -> list[dict[str, Any]]:
    raw = yaml.safe_load(RULES_PATH.read_text(encoding="utf-8"))
    assert isinstance(raw, dict)
    rules = raw.get("rules")
    assert isinstance(rules, list)
    return rules


def test_every_rule_has_check_or_prose() -> None:
    rules = _load_rules()
    assert rules, "rules.yaml must list at least one rule"
    for rule in rules:
        assert "id" in rule and "description" in rule
        has_check = "check" in rule and bool(rule["check"])
        is_prose = rule.get("prose") is True
        if is_prose:
            assert has_check is False, f"rule {rule['id']} cannot be both prose and check"
            assert rule.get("prose_reason"), f"rule {rule['id']} needs prose_reason"
        else:
            assert has_check, f"rule {rule['id']} must define check or prose"


def test_known_checks_exist_in_makefile() -> None:
    makefile = (RULES_PATH.parent / "Makefile").read_text(encoding="utf-8")
    for rule in _load_rules():
        check = rule.get("check")
        if not check or not str(check).startswith("make "):
            continue
        target = str(check).removeprefix("make ").split()[0]
        assert f"{target}:" in makefile, f"Makefile missing target for {rule['id']}"
