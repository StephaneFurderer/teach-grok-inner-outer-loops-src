"""Run inner-loop verification commands via subprocess (stdlib only)."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path
from typing import Any


def _truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    return "…\n" + text[-limit:]


def _run_step(
    repo_root: Path,
    name: str,
    argv: list[str],
    *,
    timeout: float = 180.0,
) -> dict[str, Any]:
    proc = subprocess.run(
        argv,
        cwd=repo_root,
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    stdout = proc.stdout or ""
    stderr = proc.stderr or ""
    return {
        "name": name,
        "ok": proc.returncode == 0,
        "returncode": proc.returncode,
        "stdout": _truncate(stdout, 6000),
        "stderr": _truncate(stderr, 3000),
    }


def run_inner_loop_checks(repo_root: Path) -> dict[str, Any]:
    """Run ruff, mypy, and pytest (pytest skipped when already inside a test)."""
    python = sys.executable
    checks: list[dict[str, Any]] = [
        _run_step(repo_root, "ruff check", [python, "-m", "ruff", "check", "src", "tests"]),
        _run_step(
            repo_root,
            "ruff format",
            [python, "-m", "ruff", "format", "--check", "src", "tests"],
        ),
        _run_step(repo_root, "mypy --strict", [python, "-m", "mypy", "src", "tests"]),
    ]
    if os.environ.get("PYTEST_CURRENT_TEST"):
        checks.append(
            {
                "name": "pytest",
                "ok": True,
                "skipped": True,
                "stdout": "Skipped while pytest is running to avoid recursive test runs.",
                "stderr": "",
            }
        )
    else:
        checks.append(_run_step(repo_root, "pytest", [python, "-m", "pytest", "-q"]))

    active = [c for c in checks if not c.get("skipped")]
    ok = all(bool(c.get("ok")) for c in active)
    return {"ok": ok, "checks": checks}
