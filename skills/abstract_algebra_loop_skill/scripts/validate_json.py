#!/usr/bin/env python3
"""Validate a JSON file against a JSON Schema.

Usage:
  python validate_json.py schema.json data.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

try:
    import jsonschema
except ImportError:  # pragma: no cover
    jsonschema = None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("schema")
    parser.add_argument("data")
    args = parser.parse_args()

    if jsonschema is None:
        print("jsonschema is not installed. Install with: pip install jsonschema", file=sys.stderr)
        return 2

    schema_path = Path(args.schema)
    data_path = Path(args.data)
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    data = json.loads(data_path.read_text(encoding="utf-8"))

    validator = jsonschema.Draft202012Validator(schema)
    errors = sorted(validator.iter_errors(data), key=lambda e: e.path)
    if errors:
        for err in errors:
            loc = "/".join(str(p) for p in err.path) or "<root>"
            print(f"ERROR at {loc}: {err.message}")
        return 1

    print("OK")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
