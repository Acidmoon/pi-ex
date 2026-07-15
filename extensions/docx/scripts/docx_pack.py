#!/usr/bin/env python3
"""
Pack a directory back into a .docx file.
Usage: python docx_pack.py <input_dir> <output.docx> [--validate-only]

Walks the directory, creates a ZIP archive with proper structure (no compression
for XML files, deflate for binaries), and validates basic docx requirements.
"""

import sys
import os
import zipfile


DOCX_REQUIRED = [
    '[Content_Types].xml',
    '_rels/.rels',
    'word/document.xml',
]


def pack_docx(input_dir, output_path, validate_only=False):
    """Pack a directory into a .docx file."""
    if not os.path.isdir(input_dir):
        raise FileNotFoundError(f"Directory not found: {input_dir}")

    # Validate required files
    missing = []
    for required in DOCX_REQUIRED:
        if not os.path.exists(os.path.join(input_dir, required)):
            missing.append(required)

    if missing:
        err_msg = "Missing required docx files:\n" + "\n".join(f"  - {f}" for f in missing)
        if validate_only:
            print(err_msg)
            return False
        raise ValueError(err_msg)

    if validate_only:
        print("Validation passed: all required files present.")
        return True

    # Collect all files
    file_list = []
    for root, dirs, files in os.walk(input_dir):
        for f in files:
            full_path = os.path.join(root, f)
            arcname = os.path.relpath(full_path, input_dir).replace('\\', '/')
            file_list.append((full_path, arcname))

    # Create .docx (ZIP with specific compression rules)
    with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        added = 0
        for full_path, arcname in sorted(file_list, key=lambda x: x[1]):
            # XML/rels files: no compression for fast access
            ext = os.path.splitext(arcname)[1].lower()
            if ext in ('.xml', '.rels'):
                zf.write(full_path, arcname, zipfile.ZIP_STORED)
            else:
                zf.write(full_path, arcname, zipfile.ZIP_DEFLATED)
            added += 1

    return added


def main():
    if len(sys.argv) < 3:
        print("Usage: python docx_pack.py <input_dir> <output.docx> [--validate-only]", file=sys.stderr)
        sys.exit(1)

    input_dir = sys.argv[1]
    output_path = sys.argv[2]
    validate_only = '--validate-only' in sys.argv

    try:
        added = pack_docx(input_dir, output_path, validate_only)
        if not validate_only:
            size = os.path.getsize(output_path)
            print(f"Packed {added} files into: {output_path} ({size:,} bytes)")
    except FileNotFoundError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
