"""HTTP server smoke tests."""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.request
from http.server import HTTPServer
from pathlib import Path
from typing import Any

import pytest

from signal_buffer.http_server import SignalHandler, resolve_listen_address
from signal_buffer.web_assets import repo_root_from_module


def test_resolve_listen_address_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("PORT", raising=False)
    monkeypatch.delenv("HOST", raising=False)
    assert resolve_listen_address() == ("127.0.0.1", 8765)
    assert resolve_listen_address(port=9000) == ("127.0.0.1", 9000)
    assert resolve_listen_address(host="0.0.0.0", port=8765) == ("0.0.0.0", 8765)


def test_resolve_listen_address_port_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PORT", "8080")
    monkeypatch.delenv("HOST", raising=False)
    assert resolve_listen_address() == ("0.0.0.0", 8080)
    assert resolve_listen_address(host="127.0.0.1") == ("127.0.0.1", 8080)


def _start_server(tmp_path: Path) -> tuple[HTTPServer, threading.Thread, int]:
    root = repo_root_from_module()
    handler = type(
        "H",
        (SignalHandler,),
        {
            "buffer_path": tmp_path / "http.jsonl",
            "repo_root": root,
            "synthetic_path": root / "examples" / "synthetic_signals.jsonl",
            "rules_path": root / "rules.yaml",
        },
    )
    server = HTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, thread, port


def _post_json(url: str, payload: dict[str, object] | None = None) -> Any:
    body = json.dumps(payload or {}).encode()
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    return urllib.request.urlopen(req)


def test_get_root_returns_html(tmp_path: Path) -> None:
    server, thread, port = _start_server(tmp_path)
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/") as resp:
            html = resp.read().decode()
        assert resp.status == 200
        assert "Signal Buffer" in html
        assert "/assets/app.js" in html
    finally:
        server.shutdown()
        thread.join(timeout=2)


def test_post_and_batch(tmp_path: Path) -> None:
    server, thread, port = _start_server(tmp_path)
    try:
        body = json.dumps(
            {
                "kind": "bug_report",
                "message": "http ingest works",
                "root_cause_tag": "http-smoke",
            }
        ).encode()
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/signals",
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as resp:
            assert resp.status == 201
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/batch") as resp:
            payload = json.loads(resp.read().decode())
        assert payload["group_count"] == 1
        assert payload["groups"][0]["root_cause_tag"] == "http-smoke"
        health = urllib.request.urlopen(f"http://127.0.0.1:{port}/health")
        assert health.status == 200
    finally:
        server.shutdown()
        thread.join(timeout=2)


def test_api_seed_signals_batches_clear_rules(tmp_path: Path) -> None:
    server, thread, port = _start_server(tmp_path)
    base = f"http://127.0.0.1:{port}"
    try:
        with _post_json(f"{base}/api/seed") as resp:
            seeded = json.loads(resp.read().decode())
        assert seeded["ingested"] >= 1

        with urllib.request.urlopen(f"{base}/api/signals") as resp:
            signals_payload = json.loads(resp.read().decode())
        assert signals_payload["count"] == seeded["ingested"]

        with urllib.request.urlopen(f"{base}/api/batches") as resp:
            batches = json.loads(resp.read().decode())
        assert batches["group_count"] >= 1
        assert batches["groups"]

        with urllib.request.urlopen(f"{base}/api/rules") as resp:
            rules_payload = json.loads(resp.read().decode())
        rules = rules_payload["rules"]
        assert any(r["id"] == "ruff-lint" for r in rules)

        with _post_json(f"{base}/api/clear") as resp:
            cleared = json.loads(resp.read().decode())
        assert cleared["cleared"] is True

        with urllib.request.urlopen(f"{base}/api/signals") as resp:
            assert json.loads(resp.read().decode())["count"] == 0
    finally:
        server.shutdown()
        thread.join(timeout=2)


def test_api_verify_skips_nested_pytest(tmp_path: Path) -> None:
    server, thread, port = _start_server(tmp_path)
    try:
        with _post_json(f"http://127.0.0.1:{port}/api/verify") as resp:
            payload = json.loads(resp.read().decode())
        names = [c["name"] for c in payload["checks"]]
        assert "pytest" in names
        pytest_check = next(c for c in payload["checks"] if c["name"] == "pytest")
        assert pytest_check.get("skipped") is True
    finally:
        server.shutdown()
        thread.join(timeout=2)
