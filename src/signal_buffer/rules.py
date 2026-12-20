"""Read rules.yaml without a runtime YAML dependency.

PyYAML is only a dev dependency, so the HTTP UI uses this tiny, tolerant parser
for the flat ``rules:`` list shape that rules.yaml uses. Tests cross-check it
against PyYAML so the two never drift.
"""

from __future__ import annotations

from pathlib import Path

RuleValue = str | bool
Rule = dict[str, RuleValue]

# Lauren Tan's trust ladder, strongest (most mechanical) rung first.
TRUST_RUNGS: tuple[str, ...] = ("architecture", "static", "runtime", "prose", "human")


def _scalar(raw: str) -> RuleValue:
    value = raw.strip()
    if " #" in value:
        value = value.split(" #", 1)[0].rstrip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    lowered = value.lower()
    if lowered in ("true", "yes"):
        return True
    if lowered in ("false", "no"):
        return False
    return value


def parse_rules_text(text: str) -> list[Rule]:
    """Parse the ``rules:`` list of mappings. Unknown shapes are skipped, not fatal."""
    rules: list[Rule] = []
    current: Rule | None = None
    in_rules = False
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if not line[0].isspace():
            in_rules = stripped == "rules:"
            current = None
            continue
        if not in_rules:
            continue
        if stripped.startswith("- "):
            current = {}
            rules.append(current)
            stripped = stripped[2:].strip()
        if current is None or ":" not in stripped:
            continue
        key, _, value = stripped.partition(":")
        current[key.strip()] = _scalar(value)
    return rules


def trust_rung(rule: Rule) -> str:
    """Place a rule on the trust ladder by what actually enforces it."""
    if rule.get("prose") is True:
        return "prose"
    check = str(rule.get("check", ""))
    if check == "make verify":
        return "human"  # the gate a PR must pass before a human reviews it
    if "lint" in check or "typecheck" in check:
        return "static"
    if "test" in check:
        return "runtime"
    return "architecture"


def load_rules(path: Path) -> list[Rule]:
    if not path.is_file():
        return []
    rules = parse_rules_text(path.read_text(encoding="utf-8"))
    for rule in rules:
        rule["rung"] = trust_rung(rule)
    return rules
