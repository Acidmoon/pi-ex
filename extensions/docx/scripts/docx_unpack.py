#!/usr/bin/env python3
"""
Unpack a .docx file into its constituent XML files for editing.
Usage: python docx_unpack.py <file.docx> [output_dir]

Extracts all files, pretty-prints XML, and reports the structure.
"""

import sys
import os
import zipfile
import xml.dom.minidom


def pretty_print_xml(content):
    """Attempt to pretty-print XML content. Returns original if not XML."""
    try:
        dom = xml.dom.minidom.parseString(content)
        return dom.toprettyxml(indent='  ', encoding='utf-8').decode('utf-8')
    except Exception:
        # Not XML or malformed — return as-is
        return content.decode('utf-8', errors='replace')


def unpack_docx(filepath, output_dir):
    """Unpack a .docx file to a directory."""
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"File not found: {filepath}")

    zf = zipfile.ZipFile(filepath, 'r')
    os.makedirs(output_dir, exist_ok=True)

    xml_count = 0
    other_count = 0

    for info in zf.infolist():
        target_path = os.path.join(output_dir, info.filename)
        if info.is_dir():
            os.makedirs(target_path, exist_ok=True)
            continue

        os.makedirs(os.path.dirname(target_path), exist_ok=True)

        content = zf.read(info.filename)

        # Pretty-print XML files
        if info.filename.lower().endswith('.xml') or info.filename.lower().endswith('.rels'):
            try:
                pretty = pretty_print_xml(content)
                with open(target_path, 'w', encoding='utf-8') as f:
                    f.write(pretty)
                xml_count += 1
            except Exception:
                with open(target_path, 'wb') as f:
                    f.write(content)
                other_count += 1
        else:
            with open(target_path, 'wb') as f:
                f.write(content)
            other_count += 1

    zf.close()
    return xml_count, other_count


def main():
    if len(sys.argv) < 2:
        print("Usage: python docx_unpack.py <file.docx> [output_dir]", file=sys.stderr)
        sys.exit(1)

    filepath = sys.argv[1]
    basename = os.path.splitext(os.path.basename(filepath))[0]
    output_dir = sys.argv[2] if len(sys.argv) > 2 else f"{basename}_unpacked"

    try:
        xml_count, other_count = unpack_docx(filepath, output_dir)

        # List key files for the AI
        key_structure = []
        for root, dirs, files in os.walk(output_dir):
            for f in sorted(files):
                rel = os.path.relpath(os.path.join(root, f), output_dir)
                size = os.path.getsize(os.path.join(root, f))
                key_structure.append(f"  {rel} ({size:,} bytes)")

        print(f"Unpacked: {filepath}")
        print(f"Output:   {os.path.abspath(output_dir)}")
        print(f"XML files: {xml_count} (pretty-printed)")
        print(f"Other:     {other_count}")
        print()
        print("Key files for editing:")
        for f in key_structure:
            if any(k in f.lower() for k in ['document.xml', 'styles.xml', '.rels', 'numbering',
                                              'header', 'footer', 'comments', 'content_types']):
                print(f)

    except FileNotFoundError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    except zipfile.BadZipFile:
        print(f"ERROR: Not a valid .docx file (bad ZIP): {filepath}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
