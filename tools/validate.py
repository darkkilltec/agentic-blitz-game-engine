#!/usr/bin/env python3
"""Validate every world in examples/ against schema/world.schema.json.

Usage:  python3 tools/validate.py
Exit codes: 0 = all valid, 1 = at least one failure.
Requires: pip install jsonschema
"""
import json
import pathlib
import sys

from jsonschema import Draft202012Validator

ROOT = pathlib.Path(__file__).resolve().parents[1]


def main() -> int:
    schema = json.loads((ROOT / "schema" / "world.schema.json").read_text())
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)

    examples = sorted((ROOT / "examples").glob("*.json"))
    if not examples:
        print("No examples found in examples/.")
        return 1

    failed = False
    for path in examples:
        try:
            data = json.loads(path.read_text())
        except json.JSONDecodeError as exc:
            failed = True
            print(f"FAIL  {path.relative_to(ROOT)}  (invalid JSON: {exc})")
            continue

        errors = sorted(validator.iter_errors(data), key=lambda e: e.json_path)
        if errors:
            failed = True
            print(f"FAIL  {path.relative_to(ROOT)}")
            for err in errors:
                print(f"      {err.json_path}: {err.message}")
        else:
            print(f"OK    {path.relative_to(ROOT)}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
