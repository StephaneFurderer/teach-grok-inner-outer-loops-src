"""Run the inner-loop checks (the pieces of ``make verify``) for the HTTP UI."""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import time
from collections.abc import Mapping
from dataclasses import asdict, dataclass
from pathlib import Path

OUTPUT_TAIL_LINES = 12
CHECK_TIMEOUT_SECONDS = 300

# (id, label, argv after ``python -m``) mirrors the Makefile's lint/typecheck/test targets.
CHECKS: tuple[tuple[str, str, tuple[str, ...]], ...] = (
    ("ruff-check", "ruff check", ("ruff", "check", "src", "tests")),
    ("ruff-format", "ruff format --check", ("ruff", "format", "--check", "src", "tests")),
    ("mypy", "mypy --strict", ("mypy", "src", "tests")),
    ("pytest", "pytest", ("pytest",)),
)

_run_lock = threading.Lock()


@dataclass(frozen=True)
class CheckResult:
    id: str
    label: str
    command: str
    status: str  # "pass" | "fail" | "skipped" | "error"
    seconds: float
    output: str


def _tail(text: str) -> str:
    lines = [line for line in text.strip().splitlines() if line.strip()]
    return "\n".join(lines[-OUTPUT_TAIL_LINES:])


def _run_one(check_id: str, label: str, argv: tuple[str, ...], cwd: Path) -> CheckResult:
    command = " ".join(("python -m", *argv))
    started = time.monotonic()
    try:
        proc = subprocess.run(
            [sys.executable, "-m", *argv],
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=CHECK_TIMEOUT_SECONDS,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        return CheckResult(check_id, label, command, "error", 0.0, str(exc))
    elapsed = round(time.monotonic() - started, 2)
    status = "pass" if proc.returncode == 0 else "fail"
    return CheckResult(check_id, label, command, status, elapsed, _tail(proc.stdout + proc.stderr))


def run_checks(repo_root: Path, env: Mapping[str, str] | None = None) -> dict[str, object]:
    """Run each check in ``repo_root``. Nested pytest is skipped when already under pytest."""
    environ = os.environ if env is None else env
    inside_pytest = "PYTEST_CURRENT_TEST" in environ
    results: list[CheckResult] = []
    with _run_lock:
        for check_id, label, argv in CHECKS:
            if check_id == "pytest" and inside_pytest:
                results.append(
                    CheckResult(
                        check_id,
                        label,
                        "python -m pytest",
                        "skipped",
                        0.0,
                        "Skipped: already running inside pytest (no nested test runs).",
                    )
                )
                continue
            results.append(_run_one(check_id, label, argv, repo_root))
    ok = all(r.status in ("pass", "skipped") for r in results)
    return {"ok": ok, "checks": [asdict(r) for r in results]}
