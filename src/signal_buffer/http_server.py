"""Minimal stdlib HTTP server: legacy ingest endpoints plus the interactive learning UI.

Legacy (unchanged): GET /health, POST /signals, GET /batch.
UI: GET / (static prototype page), /static/<file>, /favicon.ico and JSON under /api/*.
"""

from __future__ import annotations

import json
import os
from collections.abc import Mapping
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from signal_buffer.buffer import SignalBuffer
from signal_buffer.checks import run_checks
from signal_buffer.grouper import batch_payload, group_by_root_cause
from signal_buffer.models import Signal
from signal_buffer.rules import TRUST_RUNGS, load_rules

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8765
MAX_BODY_BYTES = 64 * 1024

STATIC_DIR = Path(__file__).resolve().parent / "static"
CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
}
# No inline scripts or styles: all buffer text reaches the page via textContent only.
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
    "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
)
SAMPLE_SIGNALS = Path("examples") / "synthetic_signals.jsonl"


def _default_repo_root() -> Path:
    """The source checkout (editable install) if we can see it, else the working directory."""
    candidate = Path(__file__).resolve().parents[2]
    if (candidate / "rules.yaml").is_file():
        return candidate
    return Path.cwd()


class SignalHandler(BaseHTTPRequestHandler):
    """Routes for the legacy ingest API and the learning UI."""

    buffer_path: Path = Path("data/signals.jsonl")
    repo_root: Path = _default_repo_root()

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_bytes(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        if content_type.startswith("text/html"):
            self.send_header("Content-Security-Policy", CSP)
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload, sort_keys=True).encode("utf-8")
        self._send_bytes(status, body, "application/json")

    def _send_static(self, name: str) -> None:
        target = (STATIC_DIR / name).resolve()
        content_type = CONTENT_TYPES.get(target.suffix)
        if target.parent != STATIC_DIR or content_type is None or not target.is_file():
            self._send_json(404, {"error": "not_found"})
            return
        self._send_bytes(200, target.read_bytes(), content_type)

    def _buffer(self) -> SignalBuffer:
        return SignalBuffer(self.buffer_path)

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/health":
            self._send_json(200, {"ok": True})
            return
        if path in ("/batch", "/api/batches"):
            groups = group_by_root_cause(self._buffer().read_all())
            self._send_json(200, batch_payload(groups))
            return
        if path in ("/", "/index.html"):
            self._send_static("index.html")
            return
        if path == "/favicon.ico":
            self._send_static("favicon.svg")
            return
        if path.startswith("/static/"):
            self._send_static(path.removeprefix("/static/"))
            return
        if path == "/api/signals":
            signals = [asdict(s) for s in self._buffer().read_all()]
            self._send_json(200, {"count": len(signals), "signals": signals})
            return
        if path == "/api/rules":
            rules = load_rules(self.repo_root / "rules.yaml")
            self._send_json(
                200,
                {"source": "rules.yaml", "rungs": list(TRUST_RUNGS), "rules": list(rules)},
            )
            return
        self._send_json(404, {"error": "not_found"})

    def _read_json_body(self) -> object:
        length = int(self.headers.get("Content-Length", "0"))
        if length > MAX_BODY_BYTES:
            raise ValueError("body_too_large")
        raw = self.rfile.read(length)
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/signals":
            self._post_signal()
            return
        if path in ("/api/seed", "/api/clear", "/api/verify"):
            # Requiring JSON forces a CORS preflight, so other sites cannot drive these.
            content_type = self.headers.get("Content-Type", "")
            if not content_type.startswith("application/json"):
                self._send_json(415, {"error": "expected_application_json"})
                return
            try:
                self._read_json_body()
            except (ValueError, UnicodeDecodeError):
                self._send_json(400, {"error": "invalid_json"})
                return
            if path == "/api/seed":
                self._post_seed()
            elif path == "/api/clear":
                self._buffer().clear()
                self._send_json(200, {"cleared": True})
            else:
                self._send_json(200, run_checks(self.repo_root))
            return
        self._send_json(404, {"error": "not_found"})

    def _post_seed(self) -> None:
        source = self.repo_root / SAMPLE_SIGNALS
        if not source.is_file():
            self._send_json(404, {"error": f"missing {SAMPLE_SIGNALS}"})
            return
        buf = self._buffer()
        added = buf.ingest_jsonl_file(source)
        self._send_json(201, {"ingested": added, "source": str(SAMPLE_SIGNALS)})

    def _post_signal(self) -> None:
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
        buf = self._buffer()
        buf.append(signal)
        self._send_json(201, {"id": signal.id, "buffer": str(buf.path)})


def resolve_bind(
    cli_host: str | None,
    cli_port: int | None,
    env: Mapping[str, str] | None = None,
) -> tuple[str, int]:
    """CLI flags win, then HOST/PORT env vars, then 127.0.0.1:8765.

    When PORT is set without --host or HOST, bind 0.0.0.0 for hosted deploys.
    """
    environ = os.environ if env is None else env
    if cli_port is not None:
        port = cli_port
    else:
        env_port = environ.get("PORT", "").strip()
        port = int(env_port) if env_port else DEFAULT_PORT
    if cli_host is not None:
        return cli_host, port
    if "HOST" in environ:
        return environ["HOST"], port
    if environ.get("PORT", "").strip() and cli_port is None:
        return "0.0.0.0", port
    return DEFAULT_HOST, port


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
    server = ThreadingHTTPServer((host, port), handler)
    print(f"signal-buffer http listening on http://{host}:{port}/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


def main(argv: list[str] | None = None) -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Run Signal Buffer HTTP server (stdlib).")
    parser.add_argument("--host", default=None, help=f"default: $HOST or {DEFAULT_HOST}")
    parser.add_argument("--port", type=int, default=None, help=f"default: $PORT or {DEFAULT_PORT}")
    parser.add_argument("--buffer", default="data/signals.jsonl")
    args = parser.parse_args(argv)
    host, port = resolve_bind(args.host, args.port)
    serve(host, port, Path(args.buffer))


if __name__ == "__main__":
    main()
