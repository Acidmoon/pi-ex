#!/usr/bin/env python3
"""Create a project scaffold for the abstract algebra loop engineering skill.
Supports timestamped run directories so multiple runs do not overwrite each other.

Usage:
    # Default: create a timestamped run directory (recommended)
    python scripts/scaffold_project.py /path/to/project

    # Custom run ID
    python scripts/scaffold_project.py /path/to/project --run-id v3

    # Direct placement (no timestamp, overwrites existing files)
    python scripts/scaffold_project.py /path/to/project --no-timestamp
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime
from pathlib import Path

DIRS = [
    "00_raw_ocr",
    "01_cleaned",
    "02_structured",
    "03_concepts",
    "04_graph",
    "05_lessons",
    "06_examples",
    "07_exercises",
    "08_review",
    "09_teacher_review",
    "10_final",
]

README = """# Abstract Algebra Learning Package Project

Run: {run_dir_name}

Suggested workflow:
1. Put OCR Markdown in `00_raw_ocr/notes_ocr.md` or `00_raw_ocr/section_*.md`.
2. Process one section at a time.
3. Store outputs in numbered folders.
4. Run audit and repair before teacher review.
5. Each run gets its own timestamped directory; no output overwrites.

To start a new run:
    python scripts/scaffold_project.py {project_dir}
"""


def make_timestamp() -> str:
    return datetime.now().strftime("%Y-%m-%d_%H%M%S")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create a timestamped run scaffold for the algebra loop skill"
    )
    parser.add_argument("project_dir", help="Project root directory")
    parser.add_argument(
        "--run-id", type=str, default=None,
        help="Custom run identifier (default: auto-generated timestamp)"
    )
    parser.add_argument(
        "--no-timestamp", action="store_true",
        help="Put files directly in project_dir (no timestamp subdirectory)"
    )
    args = parser.parse_args()

    base = Path(args.project_dir).expanduser().resolve()

    if args.no_timestamp:
        run_dir = base
        run_dir_name = base.name
    else:
        ts = args.run_id or make_timestamp()
        run_dir = base / f"run_{ts}"
        run_dir_name = f"run_{ts}"

    # Create the run directory and subdirectories
    run_dir.mkdir(parents=True, exist_ok=True)
    for dirname in DIRS:
        (run_dir / dirname).mkdir(exist_ok=True)
        keep = run_dir / dirname / ".gitkeep"
        keep.touch(exist_ok=True)

    # Write/update README
    readme = run_dir / "README.md"
    readme.write_text(
        README.format(run_dir_name=run_dir_name, project_dir=base),
        encoding="utf-8"
    )

    print()
    print("-" * 55)
    print(f"  Created run scaffold:")
    print(f"    {run_dir}")
    print(f"  Run ID: {run_dir_name}")
    print(f"  {len(DIRS)} subdirectories ready")
    if not args.no_timestamp:
        print(f"  [i] To reuse this run ID later:")
        print(f"     python scripts/scaffold_project.py {base} --run-id {ts}")
    print("-" * 55)
    print()


if __name__ == "__main__":
    main()
