"""Load rules.yaml without third-party parsers (runtime has zero deps)."""

from __future__ import annotations

from pathlib import Path
from typing import Any


def parse_rules_yaml(text: str) -> list[dict[str, Any]]:
    """Parse the project's narrow rules.yaml shape into rule dicts."""
    rules: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("- id:"):
            if current is not None:
                rules.append(current)
            current = {"id": _scalar_after_colon(line)}
            continue
        if current is None:
            continue
        if ":" not in line:
            continue
        key, _, rest = line.partition(":")
        key = key.strip()
        value = rest.strip()
        if key == "prose":
            current[key] = value == "true"
        elif key in ("id", "description", "check", "prose_reason"):
            current[key] = value
    if current is not None:
        rules.append(current)
    return rules


def _scalar_after_colon(line: str) -> str:
    return line.split(":", 1)[1].strip()


def load_rules(path: Path) -> list[dict[str, Any]]:
    return parse_rules_yaml(path.read_text(encoding="utf-8"))
