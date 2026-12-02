#!/usr/bin/env python3
"""Numeric and honesty gates for the local data pools."""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN = re.compile(r"测试|示例|样例|变体\d|菜品\d|SKU\d|Mock|Sample|Demo|name_\d+")
MEDICAL = ("治疗", "治愈", "降尿酸药效", "糖尿病食疗", "诊断", "问诊", "医生建议", "处方", "病友")


def load(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def fail(errors: list[str], message: str) -> None:
    errors.append(message)


def fingerprint(row: dict) -> tuple:
    return (
        row.get("kcal"), row.get("p"), row.get("f"), row.get("c"),
        row.get("na"), row.get("fi", 0), row.get("pur"),
    )


def check_names(errors: list[str], rows: list[dict], label: str) -> None:
    for row in rows:
        for key in ("name", "en", "title", "brand"):
            value = str(row.get(key) or "")
            if FORBIDDEN.search(value):
                fail(errors, f"{label} forbidden name: {value}")
                return
            for word in MEDICAL:
                if word in value:
                    fail(errors, f"{label} medical wording: {word}")
                    return


def check_spam(errors: list[str], rows: list[dict], label: str, limit: int = 8) -> None:
    counts = Counter(fingerprint(row) for row in rows if "kcal" in row)
    worst = counts.most_common(1)
    if worst and worst[0][1] > limit:
        fail(errors, f"{label} nutrition fingerprint repeated {worst[0][1]} times")


def main() -> int:
    errors: list[str] = []
    foods = load("src/pkg-data-raw/data/foods.json")
    dishes = load("src/pkg-data-dish/data/dishes.json")
    matrix = load("src/data/cooking.json")
    brands = load("src/pkg-data-dish/data/brands.json")
    skus = load("src/pkg-data-dish/data/skus.json")
    graph = load("src/pkg-data-tools/data/graph.json")
    rescue = load("src/pkg-data-tools/data/rescue.json")
    additives = load("src/pkg-data-tools/data/additives.json")

    if len(foods) < 3300:
        fail(errors, f"raw_foods {len(foods)} < 3300")
    cats = Counter(row["cat"] for row in foods)
    if len(cats) != 14:
        fail(errors, f"categories {len(cats)} != 14")
    for cat, count in cats.items():
        if count < 90:
            fail(errors, f"{cat} has {count}")
    if len(matrix) != 252:
        fail(errors, f"cooking_matrix {len(matrix)} != 252")
    pairs = {(row["cat"], row["method"]) for row in matrix}
    if len(pairs) != 252:
        fail(errors, "cooking matrix has duplicate cells")
    if len(dishes) < 2250:
        fail(errors, f"takeout {len(dishes)}")
    if len({row["name"] for row in brands}) < 115:
        fail(errors, f"brands {len(brands)}")
    if len(skus) < 2700:
        fail(errors, f"skus {len(skus)}")
    if len(graph) < 3400:
        fail(errors, f"meal_graph {len(graph)}")
    if len(rescue["types"]) != 15:
        fail(errors, "imbalance types")
    if len(rescue["offsets"]) < 450:
        fail(errors, f"offsets {len(rescue['offsets'])}")
    if len(rescue["moves"]) < 90:
        fail(errors, f"moves {len(rescue['moves'])}")
    if len(additives) < 1200:
        fail(errors, f"additives {len(additives)}")

    for label, rows in (
        ("foods", foods), ("dishes", dishes), ("skus", skus),
        ("additives", additives), ("brands", brands),
    ):
        check_names(errors, rows, label)
    check_spam(errors, foods, "foods")
    check_spam(errors, dishes, "dishes")
    check_spam(errors, skus, "skus", limit=8)

    for row in foods:
        if row["kcal"] < 0 or row["p"] < 0 or row["f"] < 0 or row["c"] < 0:
            fail(errors, f"negative nutrient {row['id']}")
            break
    if errors:
        print("\n".join(errors))
        return 1
    print("validate_data: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
