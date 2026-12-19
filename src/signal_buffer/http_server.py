"""Minimal stdlib HTTP ingest for outer-loop signals."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from signal_buffer.buffer import SignalBuffer
from signal_buffer.grouper import batch_payload, group_by_root_cause
from signal_buffer.models import Signal

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765


class SignalHandler(BaseHTTPRequestHandler):
    """POST /signals to ingest; GET /batch for grouped payload; GET /health."""

    buffer_path: Path = Path("data/signals.jsonl")

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_json(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload, sort_keys=True).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/health":
            self._send_json(200, {"ok": True})
            return
        if path == "/batch":
            buf = SignalBuffer(self.buffer_path)
            groups = group_by_root_cause(buf.read_all())
            self._send_json(200, batch_payload(groups))
            return
        self._send_json(404, {"error": "not_found"})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path != "/signals":
            self._send_json(404, {"error": "not_found"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            self._send_json(400, {"error": "invalid_json"})
            return
        if not isinstance(payload, dict):
            self._send_json(400, {"error": "expected_object"})
            return
        try:
            signal = Signal.from_mapping(payload)
        except (KeyError, ValueError) as exc:
            self._send_json(400, {"error": str(exc)})
            return
        buf = SignalBuffer(self.buffer_path)
        buf.append(signal)
        self._send_json(201, {"id": signal.id, "buffer": str(buf.path)})


def serve(
    host: str = DEFAULT_HOST,
    port: int = DEFAULT_PORT,
    buffer_path: Path | None = None,
) -> None:
    handler = type(
        "BoundSignalHandler",
        (SignalHandler,),
        {"buffer_path": buffer_path or SignalHandler.buffer_path},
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
    parser.add_argument("--host", default=DEFAULT_HOST)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--buffer", default="data/signals.jsonl")
    args = parser.parse_args()
    serve(args.host, args.port, Path(args.buffer))


if __name__ == "__main__":
    main()
