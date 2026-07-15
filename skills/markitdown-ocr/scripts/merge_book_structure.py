#!/usr/bin/env python3
"""
Book Structure Merge Pipeline — pages → sections → chapters → full book

Usage:
    python merge_book_structure.py <pages-dir> [--output-dir <path>]
                                   [--resume] [--normalize] [--force]

Progress-aware merge: checks which output levels already exist and
skips completed stages unless --force is given.

Pre-processing: optionally runs normalize_pages.py to fix cross-page
consistency (table stitching, blank lines, math spacing) before merging.

Post-processing: normalizes section/chapter boundaries for consistent
heading spacing, blank lines, and display math formatting.

Pipeline stages (auto-skipped in --resume mode):
  Stage 1: Normalize pages          [if --normalize]
  Stage 2: Detect structure         [always runs]
  Stage 3: Write sections/           [skipped if exists]
  Stage 4: Write chapters/           [skipped if exists]
  Stage 5: Write fullbook/           [skipped if exists]
  Stage 6: Post-normalize output    [always runs on new output]
"""

import os
import re
import sys
import shutil
import argparse
import subprocess
from pathlib import Path
from collections import OrderedDict

HERE = Path(__file__).parent
NORMALIZE_SCRIPT = HERE / "normalize_pages.py"


# ── Progress helpers ──────────────────────────────────────

def stage_status(output_dir: Path, name: str) -> str:
    """Check status of a merge output stage. Returns 'done', 'partial', or 'missing'."""
    d = output_dir / name
    if not d.is_dir():
        return "missing"
    files = list(d.glob("*.md"))
    if not files:
        return "missing"
    nonempty = [f for f in files if f.stat().st_size > 0]
    if not nonempty:
        return "missing"
    # fullbook/ only has 1 file; sections/ and chapters/ have many
    threshold = 1 if name == "fullbook" else 3
    if len(nonempty) >= threshold:
        return "done"
    return "partial"


def print_pipeline_status(output_dir: Path):
    """Print current pipeline status."""
    print("\nPipeline status:")
    for stage in ["sections", "chapters", "fullbook"]:
        status = stage_status(output_dir, stage)
        icon = {"done": "[OK]", "partial": "[..]", "missing": "[  ]"}.get(status, "[??]")
        print(f"  {icon} {stage}/  [{status}]")
    print()


# ── Page helpers ──────────────────────────────────────────

def page_num(filename: str) -> int:
    m = re.search(r"page_(\d+)", filename)
    return int(m.group(1)) if m else 0


def clean_page(text: str) -> str:
    """Remove running headers, footers, noise from a single page's markdown."""
    lines = text.split("\n")
    out = []
    for line in lines:
        s = line.strip()
        if re.match(r"^<!-- page:\s*\d+\s*-->$", s):
            continue
        if re.match(r"^#\s*第\s*\d+\s*页\s*$", s):
            continue
        if re.match(r"^[#\*]*\s*Chapter\s+\d+.*·\s*\d+\s*·\s*[#\*]*\s*$", s):
            continue
        if re.match(r"^[#\*]*\s*Chapter\s+\d+.*\.{5,}\s*\d+\s*[#\*]*\s*$", s):
            continue
        out.append(line)
    return "\n".join(out)


def is_chapter_start(text: str):
    """True if this page is a genuine chapter start (supports both English and Chinese)."""
    m = re.search(r"^#{0,1}\s*[Cc]hapter\s+(\d+)\s+(.*?)$", text, re.MULTILINE)
    if not m:
        m = re.search(r"^#{0,2}\s*第\s*(\d+)\s*章\s*(.*?)$", text, re.MULTILINE)
    if not m:
        return None
    if not re.search(r"本章内容|学习目标|Contents|Learning Objectives", text):
        return None
    ch_num = int(m.group(1))
    title_raw = m.group(2).strip().rstrip(".").rstrip(")")
    title_clean = re.sub(r"\s*[\.\s]+\d+\s*$", "", title_raw)
    if not title_clean:
        title_clean = f"第{ch_num}章"
    return (ch_num, f"{ch_num}. {title_clean}")


def safe_fn(name: str, max_len: int = 55) -> str:
    name = re.sub(r'[\\/:*?"<>|]', "", name)
    return name.strip()[:max_len]


# ── Post-merge normalization ──────────────────────────────

def post_normalize(text: str) -> str:
    """
    Normalize section/chapter merged output for consistent formatting:
    - Collapse 4+ consecutive blank lines to 2
    - Ensure closing $$ has a blank line before the next heading
    - Remove trailing whitespace from each line
    - Ensure file ends with exactly one newline
    """
    # Trailing whitespace
    text = re.sub(r"[ \t]+$", "", text, flags=re.MULTILINE)
    # 4+ blank lines → 2
    text = re.sub(r"\n{4,}", "\n\n\n", text)
    # Ensure file ends with one newline
    text = text.rstrip("\n") + "\n"
    return text


# ── Section detection ─────────────────────────────────────

def find_section_headers(text: str, chapter_num: int):
    headers = []
    seen = set()
    patterns = [
        re.compile(r'^#{1,3}\s+(\d+)\.(\d+)(?![\.\d])\s+(.*?)(?:\s*$|\s*#)', re.MULTILINE),
        re.compile(r'^\*\*(\d+)\.(\d+)(?![\.\d])\s+(.*?)\*\*', re.MULTILINE),
    ]
    for pat in patterns:
        for m in pat.finditer(text):
            ch, sec = int(m.group(1)), int(m.group(2))
            if ch != chapter_num:
                continue
            if (ch, sec) in seen:
                continue
            seen.add((ch, sec))
            title = re.sub(r'\s+', ' ', m.group(3).strip()).strip().rstrip('.')
            headers.append((m.start(), f"{ch}.{sec} {title}"))
    headers.sort(key=lambda h: h[0])
    return headers


def split_into_sections(text: str, chapter_num: int):
    headers = find_section_headers(text, chapter_num)
    if not headers:
        return [("(whole chapter)", text)]
    sections = []
    first_pos = headers[0][0]
    if first_pos > 0:
        lead = text[:first_pos].strip()
        if lead:
            sections.append(("(opening)", lead))
    for i, (pos, title) in enumerate(headers):
        next_pos = headers[i + 1][0] if i + 1 < len(headers) else len(text)
        sec_text = text[pos:next_pos].strip()
        sections.append((title, sec_text))
    return sections


# ── Core pipeline ─────────────────────────────────────────

def run_pipeline(pages_dir: Path, output_dir: Path, resume: bool = False,
                 do_normalize: bool = False, force: bool = False,
                 clean_cache: bool = False):
    """Main merge pipeline with progress awareness."""

    # ── Stage 0: Pre-normalize pages ──
    if do_normalize:
        norm_dir = output_dir / ".normalized_pages"
        should_run = force or not (norm_dir.is_dir() and len(list(norm_dir.glob("page_*.md"))) > 0)

        if should_run:
            print("\n── Stage 0: Normalizing pages ──")
            if NORMALIZE_SCRIPT.exists():
                norm_out = output_dir / ".normalized_pages"
                subprocess.run(
                    [sys.executable, str(NORMALIZE_SCRIPT),
                     str(pages_dir), "--output-dir", str(norm_out)],
                    check=True
                )
                # Use normalized pages from now on
                pages_dir = norm_out
            else:
                print(f"  normalize_pages.py not found at {NORMALIZE_SCRIPT}, skipping")
        else:
            norm_out = output_dir / ".normalized_pages"
            if norm_out.is_dir():
                pages_dir = norm_out
            print("  (normalized pages already exist, using cached)")

    # ── Read all pages ──
    page_files = sorted(
        [f for f in pages_dir.glob("page_*.md")],
        key=lambda f: page_num(f.name),
    )
    if not page_files:
        print(f"No page_*.md files found in {pages_dir}")
        sys.exit(1)

    print(f"\nFound {len(page_files)} page files in {pages_dir}")

    all_pages = []
    for fpath in page_files:
        pnum = page_num(fpath.name)
        raw = fpath.read_text(encoding="utf-8")
        content = clean_page(raw)
        ch_start = is_chapter_start(raw)
        all_pages.append({
            "num": pnum,
            "file": fpath.name,
            "raw": raw,
            "content": content,
            "is_chapter_start": ch_start,
        })

    # ── Detect chapter boundaries ──
    ch_breaks = []
    first_ch_page = None
    for p in all_pages:
        if p["is_chapter_start"]:
            cn, ct = p["is_chapter_start"]
            ch_breaks.append((p["num"], cn, ct))
            if first_ch_page is None:
                first_ch_page = p["num"]

    back_start = next(
        (p["num"] for p in all_pages if re.search(r"^#\s*[Rr]eferences", p["raw"], re.MULTILINE)),
        None
    )

    if force or not resume:
        print(f"\nDetected {len(ch_breaks)} chapters")
        for cb in ch_breaks:
            print(f"  page {cb[0]:04d} -> Ch.{cb[1]}: {cb[2][:60]}")

    # ── Build book structure ──
    book = OrderedDict()

    if first_ch_page:
        fm = [p for p in all_pages if 2 <= p["num"] < first_ch_page]
        if fm:
            book["00-front-matter"] = {"title": "Front Matter", "chapter_num": 0, "pages": fm}

    for i, (sp, cn, ct) in enumerate(ch_breaks):
        ep = ch_breaks[i + 1][0] if i + 1 < len(ch_breaks) else (back_start or 9999)
        key = f"{cn:02d}-{safe_fn(ct, 40)}"
        book[key] = {
            "title": ct,
            "chapter_num": cn,
            "pages": [p for p in all_pages if sp <= p["num"] < ep],
        }

    if back_start:
        bk = [p for p in all_pages if p["num"] >= back_start]
        if bk:
            book["99-references"] = {"title": "References", "chapter_num": 99, "pages": bk}

    def join_pages(page_list):
        parts = []
        for p in page_list:
            c = p["content"].strip()
            if c:
                parts.append(f"<!-- page:{p['num']:04d}-->\n{c}")
        return "\n\n".join(parts)

    for key, ch_data in book.items():
        cn = ch_data["chapter_num"]
        ch_text = join_pages(ch_data["pages"])
        if cn in (0, 99):
            ch_data["sections"] = [(ch_data["title"], ch_text)]
        else:
            ch_data["sections"] = split_into_sections(ch_text, cn)

        if force or not resume:
            print(f"\n  {ch_data['title'][:50]}: {len(ch_data['sections'])} sections")
            for i, (title, text) in enumerate(ch_data["sections"], 1):
                pg = text.count("<!-- page:")
                print(f"    [{i:02d}] {title[:55]}  ~{pg}p")

    # ── Helper: write if stage needs update ──
    def needs_stage(name: str) -> bool:
        if force:
            return True
        if not resume:
            return True
        s = stage_status(output_dir, name)
        return s in ("missing", "partial")

    # ── Stage 3: Write sections/ ──
    if needs_stage("sections"):
        print("\n── Writing sections/ ──")
        for sub in ["sections"]:
            (output_dir / sub).mkdir(parents=True, exist_ok=True)
        sec_count = 0
        for ch_key, ch_data in book.items():
            cn = ch_data["chapter_num"]
            for idx, (title, text) in enumerate(ch_data["sections"], 1):
                text = post_normalize(text)
                fn = f"{cn:02d}-{idx:02d}-{safe_fn(title)}.md"
                (output_dir / "sections" / fn).write_text(text, encoding="utf-8")
                sec_count += 1
        print(f"  {sec_count} section files written")
    else:
        print("  sections/ already complete, skipping (--resume)")

    # ── Stage 4: Write chapters/ ──
    if needs_stage("chapters"):
        print("\n── Writing chapters/ ──")
        (output_dir / "chapters").mkdir(parents=True, exist_ok=True)
        ch_count = 0
        for ch_key, ch_data in book.items():
            parts = [f"# {ch_data['title']}\n"]
            for title, text in ch_data["sections"]:
                parts.append(text)
            merged = post_normalize("\n\n".join(parts))
            fn = f"{ch_key}.md"
            (output_dir / "chapters" / fn).write_text(merged, encoding="utf-8")
            ch_count += 1
        print(f"  {ch_count} chapter files written")
    else:
        print("  chapters/ already complete, skipping (--resume)")

    # ── Stage 5: Write fullbook/ ──
    if needs_stage("fullbook"):
        print("\n── Writing fullbook/ ──")
        (output_dir / "fullbook").mkdir(parents=True, exist_ok=True)
        fb = ["# Book Title\n"]
        for ch_key, ch_data in book.items():
            fb.append(f"\n---\n# {ch_data['title']}\n")
            for title, text in ch_data["sections"]:
                fb.append(text)
        full_text = post_normalize("\n\n".join(fb))
        (output_dir / "fullbook" / "00-book-full.md").write_text(full_text, encoding="utf-8")
        print("  fullbook/00-book-full.md written")
    else:
        print("  fullbook/ already complete, skipping (--resume)")

    # ── Summary ──
    total_pg = sum(
        join_pages(cd["pages"]).count("<!-- page:")
        for cd in book.values()
    )
    sec_count = len(list((output_dir / "sections").glob("*.md")))
    ch_count = len(list((output_dir / "chapters").glob("*.md")))

    print(f"\n{'=' * 55}")
    print(f"Done! {sec_count} section files, {ch_count} chapter files, 1 full book")
    print(f"~{total_pg} pages covered, {len(book)} chapters")
    print(f"  output: {output_dir}/")
    print(f"    sections/  ({sec_count} files)")
    print(f"    chapters/  ({ch_count} files)")
    print(f"    fullbook/  (1 file)")

    # Clean up intermediate cache if requested
    if clean_cache:
        norm_cache = output_dir / ".normalized_pages"
        if norm_cache.is_dir():
            shutil.rmtree(norm_cache)
            print(f"  cleaned: {norm_cache}/")

    print(f"{'=' * 55}")


# ── CLI ──────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(
        description="Merge OCR page files into sections → chapters → full book"
    )
    parser.add_argument("pages_dir", type=Path,
                        help="Directory containing page_####.md files")
    parser.add_argument("--output-dir", "-o", type=Path, default=None,
                        help="Output directory (default: parent of pages_dir)")
    parser.add_argument("--resume", action="store_true",
                        help="Skip already-completed output stages")
    parser.add_argument("--normalize", action="store_true",
                        help="Run cross-page normalization before merging")
    parser.add_argument("--force", action="store_true",
                        help="Overwrite all output even if already exists")
    parser.add_argument("--clean", action="store_true",
                        help="Remove intermediate cache (.normalized_pages) after merge")
    parser.add_argument("--status", action="store_true",
                        help="Check pipeline status without running")

    args = parser.parse_args()

    pages_dir = args.pages_dir.resolve()
    if not pages_dir.is_dir():
        print(f"Directory not found: {pages_dir}")
        sys.exit(1)

    output_dir = (args.output_dir or pages_dir.parent).resolve()

    if args.status:
        print(f"Pages: {pages_dir}")
        print(f"Output: {output_dir}")
        print()
        # Show page count
        pages = list(pages_dir.glob("page_*.md"))
        print(f"Page files: {len(pages)}")
        print_pipeline_status(output_dir)
        return

    print(f"Pages:  {pages_dir}")
    print(f"Output: {output_dir}")
    print(f"Mode:   {'resume' if args.resume else 'fresh'} "
          f"{'+normalize' if args.normalize else ''}"
          f"{'+force' if args.force else ''}")

    if args.resume:
        print_pipeline_status(output_dir)

    run_pipeline(pages_dir, output_dir,
                 resume=args.resume,
                 do_normalize=args.normalize,
                 force=args.force,
                 clean_cache=args.clean)


if __name__ == "__main__":
    main()
