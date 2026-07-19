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


def semantic_errors(data) -> list[str]:
    """Cross-object rules JSON Schema cannot express. Mirrors tools/validator.mjs."""
    errors: list[str] = []
    objects = data.get("objects") if isinstance(data, dict) else None
    if not isinstance(objects, list):
        return errors

    ids: dict[str, int] = {}
    for i, obj in enumerate(objects):
        if not isinstance(obj, dict) or not isinstance(obj.get("id"), str):
            continue
        if obj["id"] in ids:
            errors.append(
                f'/objects/{i}/id: duplicate id "{obj["id"]}" (already used by /objects/{ids[obj["id"]]})'
            )
        else:
            ids[obj["id"]] = i

    for i, obj in enumerate(objects):
        if not isinstance(obj, dict):
            continue
        for prop in ("targets", "onEnter", "onExit"):
            lst = obj.get(prop)
            if not isinstance(lst, list):
                continue
            for j, target in enumerate(lst):
                if target not in ids:
                    errors.append(f'/objects/{i}/{prop}/{j}: no object with id "{target}"')
        behavior = obj.get("behavior")
        if (
            obj.get("type") == "door"
            and isinstance(behavior, dict)
            and behavior.get("opensOn") == "key"
            and not behavior.get("keyId")
        ):
            errors.append(f'/objects/{i}/behavior: opensOn "key" requires keyId')

    return errors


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
            continue

        sem_errors = semantic_errors(data)
        if sem_errors:
            failed = True
            print(f"FAIL  {path.relative_to(ROOT)}")
            for message in sem_errors:
                print(f"      {message}")
        else:
            print(f"OK    {path.relative_to(ROOT)}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
