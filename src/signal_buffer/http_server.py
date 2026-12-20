"""Minimal stdlib HTTP ingest for outer-loop signals + interactive browser UI."""

from __future__ import annotations

import json
import os
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from signal_buffer.buffer import SignalBuffer
from signal_buffer.cli import _ingest_file
from signal_buffer.grouper import batch_payload, group_by_root_cause
from signal_buffer.models import Signal
from signal_buffer.rules_loader import load_rules
from signal_buffer.verify_runner import run_inner_loop_checks
from signal_buffer.web_assets import read_asset, repo_root_from_module

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765


def resolve_listen_address(
    *,
    host: str | None = None,
    port: int | None = None,
) -> tuple[str, int]:
    """CLI flags override env; PORT set without --host binds 0.0.0.0 for hosted deploys."""
    if port is None:
        port = int(os.environ.get("PORT", str(DEFAULT_PORT)))
    if host is not None:
        return host, port
    if "HOST" in os.environ:
        return os.environ["HOST"], port
    if "PORT" in os.environ:
        return "0.0.0.0", port
    return DEFAULT_HOST, port


class SignalHandler(BaseHTTPRequestHandler):
    """Browser UI at GET /; JSON APIs for buffer, rules, and verify."""

    buffer_path: Path = Path("data/signals.jsonl")
    repo_root: Path = repo_root_from_module()
    synthetic_path: Path = repo_root_from_module() / "examples" / "synthetic_signals.jsonl"
    rules_path: Path = repo_root_from_module() / "rules.yaml"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_bytes(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload, sort_keys=True).encode("utf-8")
        self._send_bytes(status, body, "application/json")

    def _read_json_body(self) -> dict[str, object] | None:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        if not raw:
            return {}
        try:
            payload = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            return None
        if not isinstance(payload, dict):
            return None
        return payload

    def _buffer(self) -> SignalBuffer:
        return SignalBuffer(self.buffer_path)

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/":
            body, ctype = read_asset("index.html")
            self._send_bytes(200, body, ctype)
            return
        if path == "/assets/styles.css":
            body, ctype = read_asset("styles.css")
            self._send_bytes(200, body, ctype)
            return
        if path == "/assets/app.js":
            body, ctype = read_asset("app.js")
            self._send_bytes(200, body, ctype)
            return
        if path == "/health":
            self._send_json(200, {"ok": True})
            return
        if path == "/batch":
            groups = group_by_root_cause(self._buffer().read_all())
            self._send_json(200, batch_payload(groups))
            return
        if path == "/api/signals":
            signals = self._buffer().read_all()
            self._send_json(
                200,
                {
                    "count": len(signals),
                    "signals": [asdict(s) for s in signals],
                },
            )
            return
        if path == "/api/batches":
            groups = group_by_root_cause(self._buffer().read_all())
            self._send_json(200, batch_payload(groups))
            return
        if path == "/api/rules":
            rules = load_rules(self.rules_path)
            self._send_json(200, {"rules": rules, "path": str(self.rules_path)})
            return
        self._send_json(404, {"error": "not_found"})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/api/seed":
            buf = self._buffer()
            if not self.synthetic_path.is_file():
                self._send_json(404, {"error": "synthetic_file_missing"})
                return
            ingested = _ingest_file(buf, self.synthetic_path)
            self._send_json(200, {"ingested": ingested, "buffer": str(buf.path)})
            return
        if path == "/api/clear":
            buf = self._buffer()
            buf.clear()
            self._send_json(200, {"cleared": True, "buffer": str(buf.path)})
            return
        if path == "/api/verify":
            result = run_inner_loop_checks(self.repo_root)
            status = 200 if result["ok"] else 503
            self._send_json(status, result)
            return
        if path != "/signals":
            self._send_json(404, {"error": "not_found"})
            return
        payload = self._read_json_body()
        if payload is None:
            self._send_json(400, {"error": "invalid_json"})
            return
        try:
            signal = Signal.from_mapping(payload)
        except (KeyError, ValueError) as exc:
            self._send_json(400, {"error": str(exc)})
            return
        buf = self._buffer()
        buf.append(signal)
        self._send_json(201, {"id": signal.id, "buffer": str(buf.path)})


def serve(
    host: str = DEFAULT_HOST,
    port: int = DEFAULT_PORT,
    buffer_path: Path | None = None,
    repo_root: Path | None = None,
) -> None:
    root = repo_root or repo_root_from_module()
    handler = type(
        "BoundSignalHandler",
        (SignalHandler,),
        {
            "buffer_path": buffer_path or SignalHandler.buffer_path,
            "repo_root": root,
            "synthetic_path": root / "examples" / "synthetic_signals.jsonl",
            "rules_path": root / "rules.yaml",
        },
    )
    server = HTTPServer((host, port), handler)
    print(f"signal-buffer http listening on http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Run Signal Buffer HTTP server (stdlib).")
    parser.add_argument(
        "--host",
        default=None,
        help=f"Bind address (default: {DEFAULT_HOST}, or 0.0.0.0 when PORT is set)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=None,
        help=f"Listen port (default: PORT env or {DEFAULT_PORT})",
    )
    parser.add_argument("--buffer", default="data/signals.jsonl")
    args = parser.parse_args()
    bind_host, bind_port = resolve_listen_address(host=args.host, port=args.port)
    serve(bind_host, bind_port, Path(args.buffer))


if __name__ == "__main__":
    main()
