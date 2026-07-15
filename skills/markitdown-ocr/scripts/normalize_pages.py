#!/usr/bin/env python3
"""
Cross-Page Consistency Normalizer for OCR Page Files.

Scans page_####.md files and fixes inconsistencies that arise from
per-page OCR, such as fragmented tables, broken lists,
inconsistent blank spacing, and display math formatting.

Operations (in order):
1. Table stitching   — merge tables fragmented across page boundaries
2. List renumbering  — continue numbered lists across page breaks
3. Blank line normalization — collapse 3+ blank lines to 2
4. Display math spacing — ensure $$...$$ has consistent separation
5. Heading guard     — ensure # headings are preceded by blank line
6. Page-marker cleanup — normalize <!-- page:NNNN--> markers

Usage:
    python normalize_pages.py <pages-dir> [--dry-run] [--output-dir <path>]
"""

import re
import sys
import argparse
from pathlib import Path


# ── Page file helpers ──────────────────────────────────────

PAGE_RE = re.compile(r"page_(\d+)")

def page_num(name: str) -> int:
    m = PAGE_RE.search(name)
    return int(m.group(1)) if m else 0


def read_pages(pages_dir: Path):
    """Read all page_####.md files in order."""
    files = sorted(pages_dir.glob("page_*.md"), key=lambda f: page_num(f.name))
    pages = []
    for fpath in files:
        pages.append({
            "num": page_num(fpath.name),
            "path": fpath,
            "text": fpath.read_text(encoding="utf-8"),
        })
    return pages


# ── Normalization operations ───────────────────────────────

def normalize_blank_lines(text: str) -> str:
    """Collapse 3+ consecutive blank lines to 2 (one visual blank line)."""
    return re.sub(r"\n{4,}", "\n\n\n", text)


def normalize_display_math_spacing(text: str) -> str:
    """
    Ensure $$...$$ blocks are separated from surrounding text by
    exactly one blank line before and after.
    """
    # Ensure blank line before opening $$
    text = re.sub(r"(?<!\n)\n\$\$\n", r"\n\n$$\n", text)
    # Ensure blank line after closing $$
    text = re.sub(r"\n\$\$\n(?!\n)", r"\n$$\n\n", text)
    return text


def normalize_heading_spacing(text: str) -> str:
    """
    Ensure that # / ## / ### headings are preceded by a blank line
    (unless at the very start of the text).
    """
    # # heading preceded by non-blank line → add blank line
    text = re.sub(
        r"([^\n])\n(?=#{1,3}\s+\d)",
        r"\1\n\n",
        text
    )
    return text


def stitch_tables(text: str) -> str:
    """
    Stitch table fragments that were split across page boundaries.

    Detects: a table row followed by page marker, then another table row.
    Removes the page marker between them and merges the table.
    """
    # Pattern: within a table (|...| line), page marker, then more table
    # Remove page markers that sit between table lines
    stitched = re.sub(
        r"(\|[^\n]*\|\s*)\n<!-- page:\d+-->\n\s*(\|[^\n]*\|)",
        r"\1\n\2",
        text
    )
    return stitched


def renumber_lists(text: str) -> str:
    """
    Fix numbered lists that restart at 1 across page boundaries.

    Strategy:
    1. Track consecutive numbered list items.
    2. When a page marker sits between two list items, and the item
       after the marker starts at "1.", renumber it to continue from
       the previous item's number + 1.
    3. Continue sequential renumbering for all items in the same list
       until a blank line or non-list content ends the streak.

    This is heuristic and intentionally conservative: only renumbers
    when there is strong evidence of continuation across a page break.
    """
    lines = text.split("\n")
    result = []
    in_list = False
    next_number = None

    for line in lines:
        stripped = line.strip()

        # Detect numbered list item: "N. " at start of line
        list_match = re.match(r"^(\d+)\.\s", stripped)

        # Detect page marker
        is_page_marker = bool(re.match(r"^<!-- page:\d+-->$", stripped))

        if list_match and in_list:
            # Continuation of current list — assign next expected number
            current_num = int(list_match.group(1))
            if next_number is not None and current_num != next_number:
                # Renumber this line
                old_prefix = f"{current_num}."
                new_prefix = f"{next_number}."
                line = line.replace(old_prefix, new_prefix, 1)
            next_number = (next_number or current_num) + 1

        elif list_match and not in_list:
            # Start of a new list
            in_list = True
            next_number = int(list_match.group(1)) + 1

        elif is_page_marker:
            # Page break — carry in_list state across the boundary
            pass

        elif stripped == "":
            # Blank line: end the current list streak
            in_list = False
            next_number = None

        else:
            # Non-list, non-blank content: end list unless it's
            # a sub-item (indented) or continuation text
            if not stripped.startswith(" ") and not stripped.startswith("\t"):
                in_list = False
                next_number = None
            # else: indented content (sub-item) — stay in list

        result.append(line)

    return "\n".join(result)


def normalize_page_markers(text: str) -> str:
    """Normalize page marker format to consistent <!-- page:NNNN-->."""
    text = re.sub(
        r"<!--\s*page:\s*(\d+)\s*-->",
        r"<!-- page:\1-->",
        text
    )
    return text


def strip_empty_page_markers(text: str) -> str:
    """
    Remove page markers that sit between two blank lines
    (likely from empty/blank pages that the model still emitted).
    """
    text = re.sub(
        r"\n\n<!-- page:\d+-->\n\n(?=\n|$)",
        "\n\n",
        text
    )
    return text


# ── Full normalization pipeline ────────────────────────────

def normalize_page(text: str) -> str:
    """Apply all normalization passes to a single page's text."""
    text = normalize_page_markers(text)
    text = normalize_blank_lines(text)
    text = normalize_display_math_spacing(text)
    text = normalize_heading_spacing(text)
    return text


def normalize_cross_page(pages_text: str) -> str:
    """
    Apply cross-page normalizations on the full concatenated text.
    These operations need to see page boundaries.
    """
    text = stitch_tables(pages_text)
    text = strip_empty_page_markers(text)
    text = renumber_lists(text)
    text = normalize_blank_lines(text)
    return text


# ── Main ──────────────────────────────────────────────────

def run(pages_dir: Path, output_dir: Path = None, dry_run: bool = False):
    """Run normalization. Writes to output_dir (or in-place if same dir)."""
    pages = read_pages(pages_dir)
    if not pages:
        print("No page files found.")
        return

    # Single-page passes (can be done independently per page)
    normalized = []
    for p in pages:
        nt = normalize_page(p["text"])
        normalized.append(nt)

    # Cross-page pass (needs all text together)
    full_text = "\n\n".join(
        f"<!-- page:{p['num']:04d}-->\n{nt}"
        for p, nt in zip(pages, normalized)
    )
    full_text = normalize_cross_page(full_text)

    # Extract pages back from the stitched text
    # Re-split on page markers
    page_pattern = re.compile(r"<!-- page:(\d+)-->\n")
    splits = list(page_pattern.finditer(full_text))

    output_map = {}
    for i, m in enumerate(splits):
        pnum = int(m.group(1))
        start = m.end()
        end = splits[i + 1].start() if i + 1 < len(splits) else len(full_text)
        content = full_text[start:end].strip()
        output_map[pnum] = content

    # Apply any outstanding per-page normalizations after stitch
    for pnum, ptext in output_map.items():
        output_map[pnum] = normalize_blank_lines(ptext)

    # Write output
    if dry_run:
        changes = sum(
            1 for p in pages
            if output_map.get(p["num"], "") != normalize_page(p["text"])
        )
        print(f"[DRY RUN] Would update {changes}/{len(pages)} pages")
        for p in pages:
            old = normalize_page(p["text"])
            new = output_map.get(p["num"], "")
            if old != new:
                print(f"  page_{p['num']:04d}.md: changes detected")
        return

    target_dir = output_dir or pages_dir
    target_dir.mkdir(parents=True, exist_ok=True)

    written = 0
    for p in pages:
        new_text = output_map.get(p["num"])
        if new_text is None:
            continue
        out_path = target_dir / f"page_{p['num']:04d}.md"
        out_path.write_text(new_text, encoding="utf-8")
        written += 1

    print(f"Normalized {written} pages in {target_dir}")
    print(f"  [OK] Blank lines collapsed")
    print(f"  [OK] Tables stitched")
    print(f"  [OK] Math spacing fixed")
    print(f"  [OK] Heading spacing fixed")
    print(f"  [OK] Page markers canonical")


def main():
    parser = argparse.ArgumentParser(
        description="Normalize cross-page consistency of OCR page files"
    )
    parser.add_argument("pages_dir", type=Path,
                        help="Directory containing page_####.md files")
    parser.add_argument("--output-dir", "-o", type=Path, default=None,
                        help="Output directory (required unless --in-place is set)")
    parser.add_argument("--in-place", action="store_true",
                        help="Overwrite source files in-place (use with caution)")
    parser.add_argument("--dry-run", action="store_true",
                        help="Show what would change without writing")
    args = parser.parse_args()

    pages_dir = args.pages_dir.resolve()
    if not pages_dir.is_dir():
        print(f"Directory not found: {pages_dir}")
        sys.exit(1)

    output_dir = args.output_dir
    in_place = getattr(args, "in_place", False)

    if not output_dir and not in_place and not args.dry_run:
        print("Error: must specify either --output-dir <path> or --in-place")
        print("  --output-dir: write normalized pages to a new directory (recommended)")
        print("  --in-place:   overwrite source files (destructive, use with caution)")
        print("  --dry-run:    preview changes without writing")
        sys.exit(1)

    if in_place:
        output_dir = pages_dir

    run(pages_dir, output_dir, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
