#!/usr/bin/env python3
"""Estimate the WeChat package size. Prefers the built mp-weixin output."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist" / "build" / "mp-weixin"
SUBS = ("pkg-pro", "pkg-data-raw", "pkg-data-dish", "pkg-data-tools")
SKIP_PARTS = {"scripts", "marketing", "cloud_db", "cloudfunctions", "node_modules", ".git"}


def folder_size(path: Path) -> int:
    total = 0
    if not path.exists():
        return 0
    for file in path.rglob("*"):
        if not file.is_file():
            continue
        if any(part in SKIP_PARTS for part in file.parts):
            continue
        if file.suffix == ".map":
            continue
        total += file.stat().st_size
    return total


def main() -> int:
    base = DIST if DIST.exists() else ROOT / "src"
    main_bytes = 0
    sub_bytes = {name: 0 for name in SUBS}
    for file in base.rglob("*"):
        if not file.is_file() or file.suffix == ".map":
            continue
        rel = file.relative_to(base)
        if any(part in SKIP_PARTS for part in rel.parts):
            continue
        if rel.parts and rel.parts[0] in sub_bytes:
            sub_bytes[rel.parts[0]] += file.stat().st_size
        else:
            main_bytes += file.stat().st_size
    total = main_bytes + sum(sub_bytes.values())
    print(f"base={base}")
    print(f"main={main_bytes} total={total} subs={sub_bytes}")
    if main_bytes > 1_800_000:
        print("main package over 1.8MB")
        return 1
    if total > 18_000_000:
        print("total package over 18MB")
        return 1
    for name, size in sub_bytes.items():
        if size > 2_000_000:
            print(f"{name} over 2MB")
            return 1
    print("check_bundle: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
