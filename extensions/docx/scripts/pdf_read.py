#!/usr/bin/env python3
"""
Extract text from PDF files using PyPDF2.
Usage: python pdf_read.py <file.pdf> [--format text|markdown]
Output: text/markdown to stdout

Requires: pip install PyPDF2
"""

import sys
import os

try:
    from PyPDF2 import PdfReader
except ImportError:
    print("ERROR: PyPDF2 is not installed. Run: pip install PyPDF2", file=sys.stderr)
    sys.exit(1)


def extract_text(filepath, fmt='text'):
    """Extract text from all pages of a PDF."""
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"File not found: {filepath}")

    reader = PdfReader(filepath)
    total_pages = len(reader.pages)

    if total_pages == 0:
        return "PDF has no pages."

    pages_content = []
    empty_pages = 0
    total_chars = 0

    for i, page in enumerate(reader.pages):
        try:
            text = page.extract_text()
        except Exception:
            text = ''

        if text and text.strip():
            stripped = text.strip()
            pages_content.append((i + 1, stripped))
            total_chars += len(stripped)
        else:
            # Try a simpler approach for image-based pages
            empty_pages += 1
            # Still include the page marker
            pages_content.append((i + 1, '[No extractable text — may be image-based or scanned]'))

    # Build output
    lines = []

    # Metadata
    if reader.metadata:
        title = reader.metadata.title
        author = reader.metadata.author
        if title:
            lines.append(f"# {title}")
            lines.append('')
        if author:
            lines.append(f"**Author:** {author}")
            lines.append('')

    lines.append(f"**Pages:** {total_pages} ({total_chars:,} chars extracted, {empty_pages} image-based)")
    lines.append('')
    lines.append('---')
    lines.append('')

    # Page content
    for page_num, content in pages_content:
        if total_pages > 1:
            if fmt == 'markdown':
                lines.append(f"## Page {page_num}")
                lines.append('')
        lines.append(content)
        lines.append('')

    return '\n'.join(lines)


def main():
    if len(sys.argv) < 2:
        print("Usage: python pdf_read.py <file.pdf> [--format text|markdown]", file=sys.stderr)
        sys.exit(1)

    filepath = sys.argv[1]
    fmt = 'text'

    for i in range(2, len(sys.argv)):
        if sys.argv[i] == '--format' and i + 1 < len(sys.argv):
            fmt = sys.argv[i + 1]

    try:
        result = extract_text(filepath, fmt)
        print(result)
    except FileNotFoundError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"ERROR: Cannot read PDF: {e}", file=sys.stderr)
        print("Make sure PyPDF2 is installed: pip install PyPDF2", file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
