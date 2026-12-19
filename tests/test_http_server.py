"""HTTP server smoke tests."""

from __future__ import annotations

import json
import threading
import urllib.request
from http.server import HTTPServer
from pathlib import Path

from signal_buffer.http_server import SignalHandler


def test_post_and_batch(tmp_path: Path) -> None:
    buffer = tmp_path / "http.jsonl"
    handler = type("H", (SignalHandler,), {"buffer_path": buffer})
    server = HTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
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
