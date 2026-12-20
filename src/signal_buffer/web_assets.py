"""Serve packaged static UI assets (stdlib only)."""

from __future__ import annotations

import mimetypes
from importlib import resources
from pathlib import Path

_STATIC_PKG = "signal_buffer.static"

_MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
}


def repo_root_from_module() -> Path:
    return Path(__file__).resolve().parents[2]


def read_asset(name: str) -> tuple[bytes, str]:
    """Return (body, content_type) for a file under signal_buffer/static/."""
    suffix = Path(name).suffix.lower()
    content_type = _MIME.get(suffix) or mimetypes.guess_type(name)[0] or "application/octet-stream"
    with resources.files(_STATIC_PKG).joinpath(name).open("rb") as handle:
        return handle.read(), content_type
