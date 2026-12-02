#!/usr/bin/env python3
"""Section-style local audit. Exits 0 only when the gates that can run here pass."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BANNED_WORDS = ("治疗", "治愈", "降尿酸药效", "糖尿病食疗", "诊断", "问诊", "医生建议", "处方", "病友")
BANNED_STUBS = ("TODO", "待实现", "placeholder_logic", "其余省略")


def read(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def load_jsonish(path: str):
    text = re.sub(r"/\*.*?\*/", "", read(path), flags=re.S)
    return json.loads(text)


def walk_text(folder: str) -> list[Path]:
    base = ROOT / folder
    files = []
    if not base.exists():
        return files
    for path in base.rglob("*"):
        if path.is_file() and path.suffix.lower() in {".vue", ".ts", ".js", ".json", ".scss", ".css", ".md"}:
            files.append(path)
    return files


def main() -> int:
    errors: list[str] = []
    nvm = (ROOT / ".nvmrc").read_text(encoding="utf-8").strip()
    if nvm != "20":
        errors.append(".nvmrc must be 20")
    if not (ROOT / "package-lock.json").exists():
        errors.append("package-lock.json missing")
    manifest = load_jsonish("src/manifest.json")
    mp = manifest.get("mp-weixin", {})
    if mp.get("__usePrivacyCheck__") is not True:
        errors.append("missing __usePrivacyCheck__")
    if mp.get("lazyCodeLoading") != "requiredComponents":
        errors.append("lazyCodeLoading")
    if mp.get("darkmode") is not False:
        errors.append("darkmode must be false")
    project = load_jsonish("project.config.json")
    ignore = json.dumps(project.get("packOptions", {}), ensure_ascii=False)
    for token in ("scripts", "marketing", "cloud_db", "cloudfunctions", ".spec.ts", "DATA_SPOT_CHECK.md"):
        if token not in ignore:
            errors.append(f"packOptions missing {token}")
    pages = load_jsonish("src/pages.json")
    page_count = len(pages["pages"]) + sum(len(pkg["pages"]) for pkg in pages["subPackages"])
    if page_count != 13:
        errors.append(f"routes {page_count}")
    expected = [
        "pkg-pro/onboarding.vue", "pages/home.vue", "pages/search.vue",
        "pkg-data-raw/food-detail.vue", "pkg-data-dish/dining-guide.vue",
        "pkg-data-dish/group-order-card.vue", "components/ScanSheet.vue",
        "pkg-data-tools/meal-scan-result.vue", "pkg-data-tools/ingredient-result.vue",
        "pkg-data-tools/rescue-plan.vue", "pkg-data-tools/family-grocery-card.vue",
        "pages/profile.vue", "pkg-pro/analytics.vue", "pkg-pro/membership.vue",
    ]
    for rel in expected:
        if not (ROOT / "src" / rel).exists():
            errors.append(f"missing {rel}")
    if len(pages["subPackages"]) != 4:
        errors.append("subpackages")
    if "pkg-data-raw" not in json.dumps(pages.get("preloadRule", {})):
        errors.append("prefetch")
    runtime = read("src/config/runtime.ts")
    if "MOCK_MODE = true" not in runtime:
        errors.append("MOCK_MODE")
    if runtime.count("'") < 12 and "app_launch" not in runtime:
        errors.append("analytics events")
    engines = list((ROOT / "src/engines").glob("*.ts"))
    engine_names = {path.name for path in engines if path.name not in {"types.ts", "engines.spec.ts"}}
    if len(engine_names) < 6:
        errors.append("engines")
    for name in ("vision-recognize", "sync-data", "quota-pay"):
        if not (ROOT / "cloudfunctions" / name / "index.js").exists():
            errors.append(f"cloud {name}")
    cards = list((ROOT / "marketing/xhs-cards").glob("*.html"))
    if len(cards) < 90:
        errors.append(f"cards {len(cards)}")
    for card in cards:
        if card.stat().st_size <= 3072:
            errors.append(f"card small {card.name}")
            break
    for folder in ("src", "cloudfunctions"):
        for path in walk_text(folder):
            text = path.read_text(encoding="utf-8", errors="ignore")
            if path.suffix == ".spec.ts":
                continue
            for word in BANNED_WORDS:
                if word in text:
                    errors.append(f"medical {word} in {path.relative_to(ROOT)}")
                    break
            for stub in BANNED_STUBS:
                if stub in text:
                    errors.append(f"stub {stub} in {path.relative_to(ROOT)}")
                    break
            if re.search(r"ZHIPU_API_KEY\s*=\s*['\"][^'\"]+['\"]", text):
                errors.append(f"secret in {path}")
    for path in ROOT.rglob("*.ttf"):
        if "node_modules" in path.parts:
            continue
        errors.append(f"font {path}")
    proc = subprocess.run([sys.executable, str(ROOT / "scripts/validate_data.py")], cwd=ROOT)
    if proc.returncode != 0:
        errors.append("validate_data")
    bundle = subprocess.run([sys.executable, str(ROOT / "scripts/check_bundle.py")], cwd=ROOT)
    if bundle.returncode != 0:
        errors.append("check_bundle")
    if errors:
        print("\n".join(errors))
        return 1
    print("doctor: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
