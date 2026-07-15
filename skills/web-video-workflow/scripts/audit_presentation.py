#!/usr/bin/env python3
import re
import sys
from pathlib import Path


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: audit_presentation.py <presentation-dir>", file=sys.stderr)
        return 2

    root = Path(sys.argv[1]).resolve()
    src = root / "src"
    if not src.exists():
        print(f"ERROR: {src} does not exist", file=sys.stderr)
        return 2

    issues: list[str] = []

    css_files = [
        p
        for p in src.rglob("*.css")
        if "chapters" in p.parts or p.name in {"App.css"}
    ]
    tsx_files = list(src.rglob("*.tsx"))
    narr_files = list(src.rglob("narrations.ts"))

    font_re = re.compile(r"font-size\s*:\s*([0-9.]+)px")
    for path in css_files:
        text = path.read_text(encoding="utf-8", errors="ignore")
        for m in font_re.finditer(text):
            size = float(m.group(1))
            if size < 14:
                rel = path.relative_to(root)
                issues.append(f"FONT_LT_14 {rel}: {size}px")
        if text.count("@keyframes") > 6:
            rel = path.relative_to(root)
            issues.append(f"MANY_KEYFRAMES {rel}: {text.count('@keyframes')}")

    for path in tsx_files:
        text = path.read_text(encoding="utf-8", errors="ignore")
        if "src=\"/assets/" in text or "src={'/assets/" in text:
            continue
        if "chapters" in str(path) and "<svg" in text and "<img" not in text:
            rel = path.relative_to(root)
            issues.append(f"NO_REAL_IMAGE {rel}: chapter appears SVG-only")

    for path in narr_files:
        text = path.read_text(encoding="utf-8", errors="ignore")
        if "export const narrations" not in text:
            rel = path.relative_to(root)
            issues.append(f"NARRATION_EXPORT_MISSING {rel}")

    registry = src / "registry" / "chapters.ts"
    if registry.exists():
        reg = registry.read_text(encoding="utf-8", errors="ignore")
        chapter_count = reg.count("Component:")
        if chapter_count != len(narr_files):
            issues.append(
                f"CHAPTER_NARRATION_COUNT_MISMATCH registry={chapter_count} narrations={len(narr_files)}"
            )
    else:
        issues.append("REGISTRY_MISSING src/registry/chapters.ts")

    if issues:
        print("AUDIT FAIL")
        for issue in issues:
            print(f"- {issue}")
        return 1

    print("AUDIT PASS")
    print(f"checked css={len(css_files)} tsx={len(tsx_files)} narrations={len(narr_files)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
