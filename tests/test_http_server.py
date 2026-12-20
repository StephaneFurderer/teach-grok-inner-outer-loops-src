"""HTTP server tests: legacy endpoints, the learning UI assets and the /api/* endpoints."""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request
from collections.abc import Iterator
from http.server import HTTPServer
from pathlib import Path
from typing import Any

import pytest
import yaml

from signal_buffer.checks import run_checks
from signal_buffer.http_server import SignalHandler, resolve_bind
from signal_buffer.rules import load_rules, parse_rules_text

REPO_ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def base_url(tmp_path: Path) -> Iterator[str]:
    handler = type(
        "H",
        (SignalHandler,),
        {"buffer_path": tmp_path / "http.jsonl", "repo_root": REPO_ROOT},
    )
    server = HTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


def _get(url: str) -> tuple[int, str, bytes]:
    with urllib.request.urlopen(url) as resp:
        return resp.status, resp.headers.get("Content-Type", ""), resp.read()


def _get_json(url: str) -> Any:
    return json.loads(_get(url)[2].decode())


def _post(url: str, payload: object = None, content_type: str = "application/json") -> Any:
    body = json.dumps({} if payload is None else payload).encode()
    req = urllib.request.Request(
        url, data=body, headers={"Content-Type": content_type}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        return resp.status, json.loads(resp.read().decode())


# ---------------------------------------------------------------- legacy endpoints


def test_post_and_batch(base_url: str) -> None:
    status, created = _post(
        f"{base_url}/signals",
        {"kind": "bug_report", "message": "http ingest works", "root_cause_tag": "http-smoke"},
    )
    assert status == 201
    assert created["id"]
    payload = _get_json(f"{base_url}/batch")
    assert payload["group_count"] == 1
    assert payload["groups"][0]["root_cause_tag"] == "http-smoke"
    assert _get_json(f"{base_url}/health") == {"ok": True}


def test_post_signal_rejects_bad_kind(base_url: str) -> None:
    with pytest.raises(urllib.error.HTTPError) as info:
        _post(f"{base_url}/signals", {"kind": "rumour", "message": "x", "root_cause_tag": "y"})
    assert info.value.code == 400


def test_unknown_routes_404(base_url: str) -> None:
    for path in ("/nope", "/static/../http_server.py", "/static/missing.js"):
        with pytest.raises(urllib.error.HTTPError) as info:
            _get(base_url + path)
        assert info.value.code == 404


# ---------------------------------------------------------------- UI and assets


def test_index_serves_prototype_page(base_url: str) -> None:
    for path in ("/", "/?variant=B", "/?variant=D"):
        with urllib.request.urlopen(base_url + path) as resp:
            assert resp.status == 200
            assert resp.headers["Content-Type"].startswith("text/html")
            assert "script-src 'self'" in resp.headers["Content-Security-Policy"]
            html = resp.read().decode()
        assert "Three variants of the Signal Buffer learning UI" in html
        assert "?variant=" in html
        for asset in (
            "/static/prototype.css",
            "/static/shared.js",
            "/static/variant-a-loop-map.js",
            "/static/variant-b-guided-story.js",
            "/static/variant-c-live-workbench.js",
            "/static/variant-d-loop-workbench.js",
            "/static/prototype-switcher.js",
        ):
            assert asset in html


@pytest.mark.parametrize(
    ("path", "content_type", "needle"),
    [
        ("/static/prototype.css", "text/css", ".proto-switcher"),
        ("/static/shared.js", "text/javascript", "LOOP_STEPS"),
        ("/static/variant-a-loop-map.js", "text/javascript", "SB.variants.A"),
        ("/static/variant-b-guided-story.js", "text/javascript", "SB.variants.B"),
        ("/static/variant-c-live-workbench.js", "text/javascript", "SB.variants.C"),
        ("/static/variant-d-loop-workbench.js", "text/javascript", "SB.variants.D"),
        ("/static/prototype-switcher.js", "text/javascript", "history.replaceState"),
        ("/favicon.ico", "image/svg+xml", "<svg"),
    ],
)
def test_static_assets(base_url: str, path: str, content_type: str, needle: str) -> None:
    status, ctype, body = _get(base_url + path)
    assert status == 200
    assert ctype.startswith(content_type)
    assert needle in body.decode()


def test_static_js_never_uses_innerhtml() -> None:
    static = REPO_ROOT / "src" / "signal_buffer" / "static"
    for script in static.glob("*.js"):
        text = script.read_text(encoding="utf-8")
        for sink in (".innerHTML", ".outerHTML", "insertAdjacentHTML(", "document.write("):
            assert sink not in text, f"{script.name} uses {sink}"


# ---------------------------------------------------------------- /api/*


def test_api_seed_signals_batches_and_clear(base_url: str) -> None:
    assert _get_json(f"{base_url}/api/signals") == {"count": 0, "signals": []}
    status, seeded = _post(f"{base_url}/api/seed")
    assert status == 201
    expected = sum(
        1
        for line in (REPO_ROOT / "examples" / "synthetic_signals.jsonl").read_text().splitlines()
        if line.strip()
    )
    assert seeded["ingested"] == expected

    signals = _get_json(f"{base_url}/api/signals")
    assert signals["count"] == expected
    assert {"id", "kind", "message", "root_cause_tag"} <= set(signals["signals"][0])

    batches = _get_json(f"{base_url}/api/batches")
    assert batches == _get_json(f"{base_url}/batch")
    assert 0 < batches["group_count"] < expected
    assert "cli-edge-cases" in {g["root_cause_tag"] for g in batches["groups"]}

    _post(f"{base_url}/api/seed")
    assert _get_json(f"{base_url}/api/signals")["count"] == 2 * expected

    status, cleared = _post(f"{base_url}/api/clear")
    assert (status, cleared) == (200, {"cleared": True})
    assert _get_json(f"{base_url}/api/batches")["group_count"] == 0


def test_api_posts_require_json_content_type(base_url: str) -> None:
    for path in ("/api/seed", "/api/clear", "/api/verify"):
        with pytest.raises(urllib.error.HTTPError) as info:
            _post(base_url + path, content_type="text/plain")
        assert info.value.code == 415


def test_api_rules(base_url: str) -> None:
    payload = _get_json(f"{base_url}/api/rules")
    assert payload["rungs"] == ["architecture", "static", "runtime", "prose", "human"]
    by_id = {r["id"]: r for r in payload["rules"]}
    assert by_id["mypy-strict"]["rung"] == "static"
    assert by_id["pytest-suite"]["rung"] == "runtime"
    assert by_id["lean-diff"]["rung"] == "prose"
    assert by_id["run-verify-before-pr"]["rung"] == "human"


def test_api_verify_runs_checks_and_skips_nested_pytest(base_url: str) -> None:
    status, payload = _post(f"{base_url}/api/verify")
    assert status == 200
    checks = {c["id"]: c for c in payload["checks"]}
    assert list(checks) == ["ruff-check", "ruff-format", "mypy", "pytest"]
    assert checks["pytest"]["status"] == "skipped"
    for check_id in ("ruff-check", "ruff-format", "mypy"):
        assert checks[check_id]["status"] in ("pass", "fail")
    assert payload["ok"] == all(c["status"] in ("pass", "skipped") for c in checks.values())


def test_run_checks_reports_failures(tmp_path: Path) -> None:
    (tmp_path / "src").mkdir()
    (tmp_path / "tests").mkdir()
    (tmp_path / "src" / "bad.py").write_text("import os\n", encoding="utf-8")
    result = run_checks(tmp_path, env={"PYTEST_CURRENT_TEST": "x"})
    checks = result["checks"]
    assert isinstance(checks, list)
    statuses = {c["id"]: c["status"] for c in checks}
    assert statuses["ruff-check"] == "fail"
    assert result["ok"] is False


# ---------------------------------------------------------------- helpers


def test_builtin_rules_parser_matches_pyyaml() -> None:
    text = (REPO_ROOT / "rules.yaml").read_text(encoding="utf-8")
    reference = yaml.safe_load(text)["rules"]
    assert parse_rules_text(text) == reference


def test_rules_parser_is_tolerant(tmp_path: Path) -> None:
    text = (
        "# c\nother: 1\nrules:\n  - id: 'a'\n    prose: true # note\n  - junk\nnext:\n  - id: b\n"
    )
    assert parse_rules_text(text) == [{"id": "a", "prose": True}, {}]
    assert load_rules(tmp_path / "missing.yaml") == []


def test_resolve_bind_precedence() -> None:
    assert resolve_bind(None, None, {}) == ("127.0.0.1", 8765)
    assert resolve_bind(None, None, {"HOST": "0.0.0.0", "PORT": "9000"}) == ("0.0.0.0", 9000)
    assert resolve_bind("::1", 8000, {"HOST": "0.0.0.0", "PORT": "9000"}) == ("::1", 8000)
    assert resolve_bind(None, None, {"PORT": "8080"}) == ("0.0.0.0", 8080)
    assert resolve_bind("127.0.0.1", None, {"PORT": "8080"}) == ("127.0.0.1", 8080)
