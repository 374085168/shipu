#!/usr/bin/env python3
"""Append one real food row after local validation. Usage:

python3 scripts/append_food_data.py --file new_food.json
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOODS = ROOT / "src/pkg-data-raw/data/foods.json"
REQUIRED = ["id", "name", "en", "cat", "kcal", "p", "f", "c", "na", "fi", "k", "ca", "sat", "sug", "pur", "ps", "src"]
FORBIDDEN = re.compile(r"测试|示例|样例|变体\d|菜品\d|SKU\d|Mock|Sample|Demo|name_\d+")


def fingerprint(row: dict) -> tuple:
    return (row["kcal"], row["p"], row["f"], row["c"], row["na"], row["fi"], row["pur"])


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", required=True)
    args = parser.parse_args()
    incoming = json.loads(Path(args.file).read_text(encoding="utf-8"))
    missing = [key for key in REQUIRED if key not in incoming]
    if missing:
        print("missing", ",".join(missing))
        return 1
    if FORBIDDEN.search(incoming["name"]) or FORBIDDEN.search(incoming["en"]):
        print("name rejected")
        return 1
    if incoming["ps"] not in ("published", "ratio"):
        print("ps must be published or ratio")
        return 1
    for key in ("kcal", "p", "f", "c", "na", "fi"):
        if incoming[key] < 0:
            print("negative", key)
            return 1
    foods = json.loads(FOODS.read_text(encoding="utf-8"))
    if any(row["id"] == incoming["id"] or row["name"] == incoming["name"] for row in foods):
        print("duplicate id or name")
        return 1
    same = sum(1 for row in foods if fingerprint(row) == fingerprint(incoming))
    if same >= 3:
        print("fingerprint already crowded")
        return 1
    foods.append(incoming)
    FOODS.write_text(json.dumps(foods, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    manifest_path = ROOT / "data_manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        manifest.setdefault("counts", {})["raw_foods"] = len(foods)
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"appended {incoming['id']}; raw_foods={len(foods)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
