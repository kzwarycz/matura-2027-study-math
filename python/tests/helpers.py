"""Loader for the JSON fixtures shared with the Bun test suite."""

from __future__ import annotations

import json
from pathlib import Path

FIXTURES = Path(__file__).resolve().parents[2] / "fixtures"


def load(name: str) -> dict:
    """Read ``fixtures/<name>.json`` - the same file the TypeScript tests read."""
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def close(actual: float, expected: float, tolerance: float = 1e-9) -> bool:
    """Relative-tolerance comparison; the two languages may differ by an ulp."""
    return abs(actual - expected) <= tolerance * max(1.0, abs(expected))
