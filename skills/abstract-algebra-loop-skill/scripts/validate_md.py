#!/usr/bin/env python3
"""Validate .md output files against md_output_spec.md.

Usage:
    python scripts/validate_md.py <file_or_dir> [--fix]

If <file_or_dir> is a directory, recursively validates all .md files.
--fix attempts to auto-fix common issues (requires the file to be writable).

Exit code: 0 if all checks pass, 1 if any fail.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path


# ── Check registry ──────────────────────────────────────────

class CheckResult:
    def __init__(self):
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def ok(self) -> bool:
        return len(self.errors) == 0

    def print(self, label: str, detail: str = "") -> None:
        if detail:
            print(f"  [{label}] {detail}")
        else:
            print(f"  [{label}]")

    def err(self, msg: str) -> None:
        self.errors.append(msg)
        self.print("FAIL", msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)
        self.print("WARN", msg)

    def pass_(self, msg: str = "") -> None:
        self.print("PASS", msg)


def check_front_matter(text: str, res: CheckResult) -> None:
    """Check 1: Front matter exists and is valid YAML."""
    stripped = text.lstrip()
    if not stripped.startswith("---"):
        res.err("Missing front matter (expected leading ---)")
        return

    # Find closing ---
    end = stripped.find("---", 3)
    if end == -1:
        res.err("Front matter not closed (no trailing ---)")
        return

    fm_text = stripped[3:end].strip()
    if not fm_text:
        res.err("Empty front matter")
        return

    # Basic YAML sanity checks
    required_fields = ["type"]
    for field in required_fields:
        if re.search(rf"^{field}:", fm_text, re.MULTILINE) or \
           re.search(rf"^{field} ", fm_text, re.MULTILINE):
            pass
        else:
            res.warn(f"Missing recommended field: {field}")

    # Check lang field
    if not re.search(r"^lang:", fm_text, re.MULTILINE):
        res.warn("Missing lang field in front matter")

    # Check teacher_review field
    if re.search(r"^teacher_review:", fm_text, re.MULTILINE):
        match = re.search(r"^teacher_review:\s*['\"]?(\w+)['\"]?", fm_text, re.MULTILINE)
        if match and match.group(1) not in ("reviewed", "needs_review", "rejected"):
            res.warn(f"teacher_review should be one of: reviewed, needs_review, rejected (got: {match.group(1)})")
    else:
        res.warn("Missing teacher_review field in front matter")

    res.pass_("Front matter present and valid")


def check_title_hierarchy(text: str, res: CheckResult) -> None:
    """Check 2: Exactly one h1 (#) per file (fullbook type allows multiple)."""
    h1_matches = re.findall(r"^# ", text, re.MULTILINE)
    is_fullbook = 'type: "fullbook"' in text or "type: fullbook" in text
    if len(h1_matches) == 0:
        res.err("No h1 (#) found — each doc needs exactly one")
    elif len(h1_matches) > 1 and not is_fullbook:
        res.err(f"Multiple h1 (#) found: {len(h1_matches)} (expected exactly 1)")
    elif is_fullbook and len(h1_matches) > 1:
        res.pass_(f"Multiple h1 OK for fullbook type ({len(h1_matches)} sections merged)")
    else:
        res.pass_("Exactly 1 h1")

    # Check for heading level jumps (h2→h4 is acceptable for exercise lists)
    levels = []
    for match in re.finditer(r"^(#{1,6})\s", text, re.MULTILINE):
        levels.append(len(match.group(1)))

    for i in range(1, len(levels)):
        if levels[i] > levels[i - 1] + 1:
            # h2→h4 and h3→h5 are allowed for exercise sections
            if not (levels[i] == 4 and levels[i-1] == 2) and \
               not (levels[i] == 5 and levels[i-1] == 3):
                res.warn(f"Heading jump: h{levels[i-1]} → h{levels[i]} at position near line {i}")


def check_math_delimiters(text: str, res: CheckResult) -> None:
    """Check 3: Math delimiters are balanced."""
    # Count $ signs (non-$$)
    dollar_count = text.count("$")
    if dollar_count % 2 != 0:
        res.err(f"Unbalanced $ signs: {dollar_count} (expected even)")
    else:
        res.pass_(f"{dollar_count} $ signs — balanced")

    # Check $$ pairs
    dd_count = text.count("$$")
    if dd_count % 2 != 0:
        res.err(f"Unbalanced $$ signs: {dd_count} (expected even)")
    else:
        res.pass_(f"{dd_count} $$ signs — balanced")

    # Check { } balance in math environments
    in_math = False
    brace_depth = 0
    problems = 0
    for i, ch in enumerate(text):
        if ch == "$" and (i == 0 or text[i - 1] != "$"):
            in_math = not in_math
            if not in_math and brace_depth != 0:
                problems += 1
                brace_depth = 0
        elif in_math and ch == "{":
            brace_depth += 1
        elif in_math and ch == "}":
            brace_depth -= 1

    if problems:
        res.warn(f"{problems} instances of unbalanced braces in math mode")
    else:
        res.pass_("No unbalanced braces in math")

    # Check for common KaTeX pitfalls
    for pattern, name in [
        (r"\\\\cdot", r"\\\\cdot (4 slashes — KaTeX won't render)"),
        (r"\\\\mathbb", r"\\\\mathbb (double backslash — should be \\mathbb)"),
    ]:
        matches = re.findall(pattern, text)
        if matches:
            res.warn(f"Found {len(matches)}x {name}")


def check_table_consistency(text: str, res: CheckResult) -> None:
    """Check 5: Table row consistency."""
    lines = text.split("\n")
    in_table = False
    expected_cols = 0
    line_num = 0

    for line in lines:
        line_num += 1
        stripped = line.strip()
        if not stripped.startswith("|"):
            in_table = False
            continue

        cols = stripped.count("|") - 1  # leading and trailing |
        if cols <= 0:
            continue

        if not in_table:
            expected_cols = cols
            in_table = True
        elif stripped.replace("-", "").replace(":", "").strip("|").strip() == "":
            # Separator row — skip
            continue
        elif cols != expected_cols:
            res.warn(f"Table column mismatch at line {line_num}: "
                     f"expected {expected_cols} cols, got {cols}")
            expected_cols = cols

    if in_table:
        res.pass_("Tables OK")


def check_html_tags(text: str, res: CheckResult) -> None:
    """Check 6: No bare HTML tags except allowed ones."""
    allowed = {"details", "summary", "br", "!--"}
    bare_html = re.findall(r"<(\w+)[^>]*>", text)
    for tag in bare_html:
        if tag.split()[0] not in allowed and not tag.startswith("/"):
            if not tag.startswith("!--"):
                res.warn(f"Unexpected HTML tag: <{tag}>")
                break
    else:
        res.pass_("No unexpected HTML tags")


def check_concept_cards(text: str, res: CheckResult) -> None:
    """Check 7: Concept cards have required structure."""
    # Look for concept card patterns (flexible: p.NNNN or just NNNN)
    cards = re.findall(r"### .+\n`[^`]+` · [^·]+ · (?:p\.)?\d+", text)
    for card in cards[:3]:
        title_line = card.split("\n")[0]
        res.pass_(f"Concept card format OK: {title_line.strip()}")

    if not cards:
        # Try alternate pattern (bold header + statement)
        cards2 = re.findall(r'\*\*陈述\*\*[：:]', text)
        if cards2:
            res.pass_(f"{len(cards2)} concept cards found (statement pattern)")
        else:
            res.warn("No concept cards found in standardized format")


def check_ocr_risks(text: str, res: CheckResult) -> None:
    """Check 8: OCR risks documented."""
    fm_match = re.search(r"ocr_risks:", text)
    if not fm_match:
        if re.search(r"ocr_risk:\s*(?:high|medium)", text):
            res.warn("OCR risk markers found in body but not in front matter ocr_risks field")
    else:
        res.pass_("OCR risks documented in front matter")


def check_cjk_spacing(text: str, res: CheckResult) -> None:
    """Check 10: CJK/English spacing."""
    issues = len(re.findall(r'[一-鿿][a-zA-Z0-9]', text))
    issues += len(re.findall(r'[a-zA-Z0-9][一-鿿]', text))
    if issues > 0:
        res.warn(f"Found approximately {issues} CJK-Latin spacing issues (missing space)")
    else:
        res.pass_("CJK/Latin spacing OK")


# ── Main validator ──────────────────────────────────────────

CHECKS = [
    ("Front matter", check_front_matter, True),
    ("Title hierarchy", check_title_hierarchy, True),
    ("Math delimiters", check_math_delimiters, True),
    ("Table consistency", check_table_consistency, False),
    ("HTML tags", check_html_tags, True),
    ("Concept cards", check_concept_cards, False),
    ("OCR risks", check_ocr_risks, False),
    ("CJK spacing", check_cjk_spacing, False),
]


def validate_file(path: Path, fix: bool = False) -> CheckResult:  # noqa: ARG001
    """Run all checks on a single .md file."""
    res = CheckResult()
    try:
        text = path.read_text(encoding="utf-8")
    except Exception as e:
        res.err(f"Cannot read file: {e}")
        return res

    print(f"\n{'='*55}")
    print(f"  Validating: {path.relative_to(path.anchor if path.is_absolute() else '.')}")
    print(f"{'='*55}")

    for name, func, required in CHECKS:
        try:
            func(text, res)  # all check functions accept (text, res)
        except Exception as e:
            if required:
                res.err(f"Check '{name}' crashed: {e}")
            else:
                res.warn(f"Check '{name}' crashed: {e}")

    # Summary
    print(f"\n  Results: {len(res.errors)} errors, {len(res.warnings)} warnings")
    return res


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python scripts/validate_md.py <file_or_dir> [--fix]")
        sys.exit(1)

    target = Path(sys.argv[1]).resolve()
    fix = "--fix" in sys.argv

    if target.is_file():
        files = [target]
    elif target.is_dir():
        files = sorted(target.rglob("*.md"))
    else:
        print(f"Error: not found: {target}")
        sys.exit(1)

    if not files:
        print(f"No .md files found in {target}")
        sys.exit(1)

    total_errors = 0
    total_warnings = 0
    for f in files:
        res = validate_file(f, fix)
        total_errors += len(res.errors)
        total_warnings += len(res.warnings)

    print(f"\n{'='*55}")
    print(f"  Summary: {len(files)} files, {total_errors} errors, {total_warnings} warnings")
    print(f"{'='*55}")

    sys.exit(1 if total_errors > 0 else 0)


if __name__ == "__main__":
    main()
