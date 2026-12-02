#!/usr/bin/env python3
"""Write DATA_SPOT_CHECK.md with a fixed seed."""

from __future__ import annotations

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEED = 20261201


def load(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def sample(rows: list, n: int = 15) -> list:
    rng = random.Random(SEED)
    if len(rows) <= n:
        return rows
    return [rows[i] for i in sorted(rng.sample(range(len(rows)), n))]


def line_food(row: dict) -> str:
    return (
        f"- {row.get('name')}｜{row.get('en')}｜{row.get('cat') or row.get('group') or row.get('brand')}｜"
        f"{row.get('kcal')} kcal｜蛋白 {row.get('p')}｜脂肪 {row.get('f')}｜碳水 {row.get('c')}｜"
        f"嘌呤 {row.get('pur')}（{row.get('ps')}）｜{row.get('src')}｜{row.get('id')}"
    )


def main() -> None:
    foods = load("src/pkg-data-raw/data/foods.json")
    dishes = load("src/pkg-data-dish/data/dishes.json")
    matrix = load("src/data/cooking.json")
    brands = load("src/pkg-data-dish/data/brands.json")
    skus = load("src/pkg-data-dish/data/skus.json")
    graph = load("src/pkg-data-tools/data/graph.json")
    rescue = load("src/pkg-data-tools/data/rescue.json")
    additives = load("src/pkg-data-tools/data/additives.json")
    parts = [
        "# 数据抽查",
        "",
        f"固定种子 `{SEED}`。每个池抽 15 条，品牌清单完整列出。",
        "",
        "## 食材 raw_foods",
        *[line_food(row) for row in sample(foods)],
        "",
        "## 烹饪矩阵",
        *[
            f"- {row['cat']} / {row['method']}｜得率 {row['yield']}｜蛋白 {row['p']}｜脂肪 {row['f']}｜嘌呤 {row['pur']}"
            for row in sample(matrix)
        ],
        "",
        "## 外食 takeout_dishes",
        *[line_food(row) for row in sample(dishes)],
        "",
        "## 品牌单品",
        *[line_food(row) for row in sample(skus)],
        "",
        "## 配料共现",
        *[f"- {row['dish']} ← {row['name']} {row['g']} g｜{row['en']}" for row in sample(graph)],
        "",
        "## 结构回补",
        *[f"- {row['type']}｜{row['name']}｜{row['why']}" for row in sample(rescue["offsets"])],
        "",
        "## 添加剂",
        *[f"- {row['name']}｜INS {row['ins']}｜{row['func']}" for row in sample(additives)],
        "",
        f"## 全部品牌（{len(brands)}）",
        *[f"- {row['name']}｜{row['n']} 个单品｜{row['id']}" for row in sorted(brands, key=lambda item: item["name"].lower())],
        "",
    ]
    (ROOT / "DATA_SPOT_CHECK.md").write_text("\n".join(parts), encoding="utf-8")
    print("wrote DATA_SPOT_CHECK.md")


if __name__ == "__main__":
    main()
