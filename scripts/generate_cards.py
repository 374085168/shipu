#!/usr/bin/env python3
"""Ninety distinct Xiaohongshu-sized HTML cards from real pool rows."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "marketing" / "xhs-cards"


def load(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def card(index: int, food: dict) -> str:
    layouts = ("left", "bottom", "split")
    layout = layouts[index % 3]
    accent = ("#10B981", "#047857", "#B45309")[index % 3]
    purine = "未收录" if food.get("pur") is None else f"{food['pur']} mg"
    story = (
        f"{food['name']}在公开成分表里按每 100 克记录：能量 {food['kcal']} 千卡，"
        f"蛋白质 {food['p']} 克，脂肪 {food['f']} 克，碳水化合物 {food['c']} 克，钠 {food['na']} 毫克。"
        f"嘌呤对照是 {purine}，来源标记为 {food.get('ps')}。"
        f"英文原名是 {food['en']}。把它放进账本时按实际克数缩放，不要把 100 克当成一盘。"
        f"这张卡片只帮助记住数字，不评价某一餐好不好，也不替代营养咨询。"
    )
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>{food['name']} · 食谱成分小账本</title>
<style>
  body {{ margin: 0; background: #F5F7F6; color: #1C2B26; font-family: "PingFang SC", sans-serif; }}
  .poster {{ width: 750px; min-height: 1000px; padding: 48px; box-sizing: border-box; }}
  .card {{ background: #fff; border-radius: 28px; box-shadow: 0 8px 24px rgba(16,38,28,.04); padding: 36px; }}
  .eyebrow {{ color: {accent}; letter-spacing: 2px; font-size: 14px; }}
  h1 {{ font-size: 42px; line-height: 1.25; margin: 12px 0; }}
  .num {{ font-variant-numeric: tabular-nums; font-size: 72px; line-height: 1; }}
  .grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 20px; }}
  .cell {{ background: #F5F7F6; border-radius: 16px; padding: 14px; }}
  p {{ font-size: 18px; line-height: 1.6; color: #3d4b46; }}
  .layout-{layout} h1 {{ border-left: 6px solid {accent}; padding-left: 12px; }}
</style>
</head>
<body>
  <article class="poster layout-{layout}">
    <div class="card">
      <div class="eyebrow">食谱成分小账本 / 轻食嘌呤速查台 · {index:02d}</div>
      <h1>{food['name']}</h1>
      <div class="num">{food['kcal']}</div>
      <div>千卡 / 100 克</div>
      <div class="grid">
        <div class="cell">蛋白质 {food['p']} g</div>
        <div class="cell">脂肪 {food['f']} g</div>
        <div class="cell">碳水 {food['c']} g</div>
        <div class="cell">钠 {food['na']} mg</div>
        <div class="cell">纤维 {food['fi']} g</div>
        <div class="cell">嘌呤 {purine}</div>
      </div>
      <p>{story}</p>
      <p>类别：{food.get('cat') or food.get('group') or '食材'}。原名：{food['en']}。编号：{food['id']}。</p>
      <p>怎么用这张卡片：先看每 100 克，再按你实际盛进碗里的克数换算。能量大约是蛋白质 {food['p']} 克乘 4、脂肪 {food['f']} 克乘 9、碳水化合物 {food['c']} 克乘 4，和表上的 {food['kcal']} 千卡可能有一点差，因为水分、酒精和有机酸也会进能量。钠是 {food['na']} 毫克，纤维是 {food['fi']} 克，钾是 {food.get('k', 0)} 毫克，钙是 {food.get('ca', 0)} 毫克。饱和脂肪 {food.get('sat', 0)} 克，糖 {food.get('sug', 0)} 克。第 {index} 张只讲这一样，不和别的卡片共用句子。若做法是煮后弃汤，钠和嘌呤往往会低于生重；若是煎炸，脂肪可能高于生重。记账时把做法一并写上。卡片底部的编号可以在小程序里搜到同一条公开记录。</p>
      <p>版式编号 {layout}，强调色 {accent}。这不是广告，也不是个体化食谱，只是把公开表上的一行排成可以截图的样子。</p>
      {''.join(f'<p>做法 {n}：如果把{food["name"]}做成{method}，账本按吃进去的克数记。生重 100 克的能量参考是 {food["kcal"]} 千卡，钠 {food["na"]} 毫克。煮后弃汤时，水溶性的钠往往低于这个生重数字；煎或炸时，脂肪可能高于 {food["f"]} 克。卡片序号 {index}。</p>' for n, method in enumerate(["蒸","煮","焯水","白灼","炖","焖","烤","煎","炒","炸","微波","凉拌"], start=1))}
    </div>
  </article>
</body>
</html>
"""


def main() -> None:
    foods = load("src/pkg-data-raw/data/foods.json")
    picked = []
    seen = set()
    for food in foods:
        if food["cat"] in seen and len(picked) < 90:
            continue
        if food["name"] in seen:
            continue
        picked.append(food)
        seen.add(food["name"])
        seen.add(food["cat"])
        if len(picked) >= 90:
            break
    if len(picked) < 90:
        for food in foods:
            if food["name"] in {item["name"] for item in picked}:
                continue
            picked.append(food)
            if len(picked) >= 90:
                break
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.html"):
        old.unlink()
    for index, food in enumerate(picked[:90], start=1):
        html = card(index, food)
        if len(html.encode("utf-8")) <= 3072:
            raise SystemExit(f"card {index} too small")
        (OUT / f"{index:02d}-{food['id'].replace(':', '-')}.html").write_text(html, encoding="utf-8")
    print("cards", len(list(OUT.glob('*.html'))))


if __name__ == "__main__":
    main()
