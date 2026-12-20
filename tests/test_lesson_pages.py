"""Lesson diagrams must be openable as HTML in a browser."""

from __future__ import annotations

from pathlib import Path

LESSONS = Path(__file__).resolve().parents[1] / "lessons"
DIAGRAM_LESSONS = (
    "01-inner-vs-outer-loop",
    "02-structure-over-prose",
    "03-verification-and-proof",
    "04-buffering-and-routines",
)


def test_diagram_lessons_have_browser_pages() -> None:
    index = (LESSONS / "index.html").read_text(encoding="utf-8")
    css = LESSONS / "lesson.css"
    assert css.is_file()
    for stem in DIAGRAM_LESSONS:
        markdown = (LESSONS / f"{stem}.md").read_text(encoding="utf-8")
        page = (LESSONS / f"{stem}.html").read_text(encoding="utf-8")
        assert "```mermaid" in markdown
        assert f"{stem}.html" in markdown
        assert "<svg" in page
        assert 'href="lesson.css"' in page
        assert f"{stem}.html" in index
