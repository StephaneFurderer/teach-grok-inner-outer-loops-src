.PHONY: lint typecheck test verify install-dev

PYTHON ?= python3
PIP ?= pip

install-dev:
	$(PIP) install -e ".[dev]"

lint:
	$(PYTHON) -m ruff check src tests
	$(PYTHON) -m ruff format --check src tests

typecheck:
	$(PYTHON) -m mypy src tests

test:
	$(PYTHON) -m pytest

verify: lint typecheck test