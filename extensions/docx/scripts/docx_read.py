#!/usr/bin/env python3
"""
Extract text from .docx files (ZIP + XML parsing, zero dependencies).
Usage: python docx_read.py <file.docx> [--format text|markdown] [--include-del-text]
Output: text/markdown to stdout
"""

import sys
import zipfile
import xml.etree.ElementTree as ET
from io import StringIO

NS = {
    'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'pic': 'http://schemas.openxmlformats.org/drawingml/2006/picture',
    'mc': 'http://schemas.openxmlformats.org/markup-compatibility/2006',
    'w14': 'http://schemas.microsoft.com/office/word/2010/wordml',
}


def get_style(paragraph, ns=NS):
    """Get the style ID of a paragraph element."""
    pPr = paragraph.find('w:pPr', ns)
    if pPr is not None:
        pStyle = pPr.find('w:pStyle', ns)
        if pStyle is not None:
            return pStyle.get('{%s}val' % ns['w'], 'Normal')
    return 'Normal'


def get_num_id(paragraph, ns=NS):
    """Get the numbering ID and level of a paragraph."""
    pPr = paragraph.find('w:pPr', ns)
    if pPr is not None:
        numPr = pPr.find('w:numPr', ns)
        if numPr is not None:
            numId = numPr.find('w:numId', ns)
            ilvl = numPr.find('w:ilvl', ns)
            if numId is not None:
                nid = numId.get('{%s}val' % ns['w'], None)
                level = int(ilvl.get('{%s}val' % ns['w'], '0')) if ilvl is not None else 0
                return (nid, level)
    return None


def paragraph_text(paragraph, fmt='text', include_del=False, ns=NS):
    """Extract text from a paragraph element."""
    parts = []

    # Handle hyperlinks recursively
    def extract_runs(elem, ns):
        for child in elem:
            tag = child.tag
            # Remove namespace prefix for matching
            local = tag.split('}')[-1] if '}' in tag else tag

            if local == 'r':
                # Regular run
                t = child.find('w:t', ns)
                if t is not None:
                    space = t.get('{http://www.w3.org/XML/1998/namespace}space', 'default')
                    text = t.text or ''
                    if space == 'preserve' and text and text[0] == ' ':
                        text = ' ' + text.lstrip()
                    parts.append(text)
            elif local == 'delText' and include_del:
                text = child.text or ''
                parts.append(text)
            elif local == 'tab':
                parts.append('\t')
            elif local == 'br':
                parts.append('\n')
            elif local == 'drawing':
                parts.append('[Image]')
            elif local == 'object':
                parts.append('[Embedded Object]')
            elif local == 'hyperlink':
                # Recurse into hyperlink
                extract_runs(child, ns)
            elif local == 'fldSimple':
                # Field (skip field codes, try to get result)
                extract_runs(child, ns)
            elif local == 'instrText':
                # Field instructions like TOC / PAGE — skip
                pass
            elif local == 'fldChar':
                # Field character markers — skip
                pass
            elif local == 'footnoteReference':
                fn_id = child.get('{%s}id' % ns['w'], '')
                parts.append(f'[^{fn_id}]')
            elif local == 'endnoteReference':
                en_id = child.get('{%s}id' % ns['w'], '')
                parts.append(f'[^{en_id}]')
            elif local == 'sym':
                # Symbol character
                char = child.get('{%s}char' % ns['w'], '')
                if char:
                    parts.append(char)

    extract_runs(paragraph, ns)
    return ''.join(parts)


def is_list_paragraph(paragraph, ns=NS):
    """Check if a paragraph is part of a numbered/bulleted list."""
    return get_num_id(paragraph, ns) is not None


def extract_images(zf, ns=NS):
    """Extract image info from document relationships."""
    images = []
    try:
        rels_xml = zf.read('word/_rels/document.xml.rels')
        rels_root = ET.fromstring(rels_xml)

        rel_ns = 'http://schemas.openxmlformats.org/package/2006/relationships'
        for rel in rels_root:
            rtype = rel.get('Type', '')
            target = rel.get('Target', '')
            rid = rel.get('Id', '')
            if 'image' in rtype.lower():
                images.append({'id': rid, 'path': 'word/' + target, 'target': target})
    except KeyError:
        pass
    return images


def extract_headers_footers(zf, fmt='text', include_del=False, ns=NS):
    """Extract text from headers and footers."""
    results = {'headers': [], 'footers': []}
    try:
        rels_xml = zf.read('word/_rels/document.xml.rels')
        rels_root = ET.fromstring(rels_xml)

        rel_ns = 'http://schemas.openxmlformats.org/package/2006/relationships'
        for rel in rels_root:
            rtype = rel.get('Type', '')
            target = rel.get('Target', '')
            if 'header' in rtype.lower():
                try:
                    path = 'word/' + target
                    root = ET.fromstring(zf.read(path))
                    parts = []
                    for p in root.findall('.//w:p', ns):
                        t = paragraph_text(p, fmt, include_del, ns)
                        if t.strip():
                            parts.append(t.strip())
                    if parts:
                        results['headers'].append('\n'.join(parts))
                except (KeyError, ET.ParseError):
                    pass
            elif 'footer' in rtype.lower():
                try:
                    path = 'word/' + target
                    root = ET.fromstring(zf.read(path))
                    parts = []
                    for p in root.findall('.//w:p', ns):
                        t = paragraph_text(p, fmt, include_del, ns)
                        if t.strip():
                            parts.append(t.strip())
                    if parts:
                        results['footers'].append('\n'.join(parts))
                except (KeyError, ET.ParseError):
                    pass
    except (KeyError, ET.ParseError):
        pass
    return results


def read_docx(filepath, fmt='text', include_del=False):
    """Read a .docx file and extract text content."""
    zf = zipfile.ZipFile(filepath, 'r')

    # Read main document
    try:
        doc_xml = zf.read('word/document.xml')
    except KeyError:
        raise ValueError("Not a valid .docx file: missing word/document.xml")

    root = ET.fromstring(doc_xml)
    body = root.find('w:body', NS)
    if body is None:
        return ""

    # Get numbering info for list detection
    numbering = {}
    try:
        num_xml = zf.read('word/numbering.xml')
        num_root = ET.fromstring(num_xml)
        for abs_num in num_root.findall('w:abstractNum', NS):
            abs_id = abs_num.get('{%s}abstractNumId' % NS['w'])
            for lvl in abs_num.findall('w:lvl', NS):
                ilvl = lvl.get('{%s}ilvl' % NS['w'])
                num_fmt = lvl.find('w:numFmt', NS)
                lvl_text = lvl.find('w:lvlText', NS)
                fmt_val = num_fmt.get('{%s}val' % NS['w'], 'decimal') if num_fmt is not None else 'decimal'
                lvl_txt = lvl_text.get('{%s}val' % NS['w'], '%1') if lvl_text is not None else '%1'
                numbering[(abs_id, int(ilvl) if ilvl is not None else 0)] = (fmt_val, lvl_txt)
    except (KeyError, ET.ParseError):
        pass

    # Extract images
    images = extract_images(zf)
    image_paths = {img['id']: img['path'] for img in images}

    # Extract headers/footers
    hf = extract_headers_footers(zf, fmt, include_del)

    zf.close()

    output_parts = []
    numbered_counters = {}  # Track numbering counters per numId

    # Add headers
    if hf['headers']:
        output_parts.append('---')
        for h in hf['headers']:
            output_parts.append(f'[Header] {h}')
        output_parts.append('---')

    for elem in body:
        tag = elem.tag.split('}')[-1] if '}' in elem.tag else elem.tag

        if tag == 'p':
            text = paragraph_text(elem, fmt, include_del)
            style = get_style(elem)

            if not text.strip() and not is_list_paragraph(elem):
                output_parts.append('')
                continue

            indent = ''
            num_info = get_num_id(elem)
            if num_info is not None:
                nid, level = num_info
                abs_id = None
                # Map numId to abstractNumId via numbering XML
                try:
                    # Simple approach: just detect it's a list item
                    bullet_chars = '•◦▪▸▹▪-–—'
                    if fmt == 'markdown':
                        prefix = '  ' * level
                        abs_key = (nid, level)
                        num_fmt, lvl_text = numbering.get(abs_key, ('bullet', '%1'))
                        if num_fmt == 'bullet':
                            output_parts.append(f'{prefix}- {text}')
                        else:
                            # Numbered list
                            if nid not in numbered_counters:
                                numbered_counters[nid] = 1
                            else:
                                numbered_counters[nid] += 1
                            output_parts.append(f'{prefix}{numbered_counters[nid]}. {text}')
                        continue
                except Exception:
                    pass
                output_parts.append(f'  {text}' if fmt == 'markdown' else text)
                continue

            if fmt == 'markdown':
                style_lower = style.lower() if style else ''
                if 'heading1' in style_lower or 'title' in style_lower:
                    output_parts.append(f'# {text}')
                elif 'heading2' in style_lower:
                    output_parts.append(f'## {text}')
                elif 'heading3' in style_lower:
                    output_parts.append(f'### {text}')
                elif 'heading4' in style_lower:
                    output_parts.append(f'#### {text}')
                elif 'heading5' in style_lower:
                    output_parts.append(f'##### {text}')
                elif 'heading6' in style_lower:
                    output_parts.append(f'###### {text}')
                else:
                    output_parts.append(text)
            else:
                output_parts.append(text)

        elif tag == 'tbl':
            # Extract table
            rows = []
            for row in elem.findall('w:tr', NS):
                cells = []
                for cell in row.findall('w:tc', NS):
                    cell_parts = []
                    for p in cell.findall('.//w:p', NS):
                        t = paragraph_text(p, fmt, include_del)
                        cell_parts.append(t.strip())
                    cells.append(' '.join(cp for cp in cell_parts if cp))
                rows.append(cells)

            if rows:
                if fmt == 'markdown' and len(rows) > 0:
                    # Markdown table
                    max_cols = max(len(r) for r in rows)
                    # Normalize rows
                    for r in rows:
                        while len(r) < max_cols:
                            r.append('')

                    # Header row
                    output_parts.append('| ' + ' | '.join(rows[0]) + ' |')
                    output_parts.append('| ' + ' | '.join(['---'] * max_cols) + ' |')

                    # Data rows
                    for r in rows[1:]:
                        output_parts.append('| ' + ' | '.join(r) + ' |')
                else:
                    # Plain text table
                    for r in rows:
                        output_parts.append('\t'.join(r))
            output_parts.append('')

        elif tag == 'sectPr':
            # Section properties - skip
            pass

    # Add footers
    if hf['footers']:
        output_parts.append('')
        output_parts.append('---')
        for f in hf['footers']:
            output_parts.append(f'[Footer] {f}')
        output_parts.append('---')

    # List images
    if images:
        output_parts.append('')
        output_parts.append('## Embedded Images')
        for img in images:
            output_parts.append(f'- {img["target"]}')

    return '\n'.join(output_parts)


def main():
    if len(sys.argv) < 2:
        print("Usage: python docx_read.py <file.docx> [--format text|markdown] [--include-del-text]", file=sys.stderr)
        sys.exit(1)

    filepath = sys.argv[1]
    fmt = 'text'
    include_del = False

    for i in range(2, len(sys.argv)):
        if sys.argv[i] == '--format' and i + 1 < len(sys.argv):
            fmt = sys.argv[i + 1]
        if sys.argv[i] == '--include-del-text':
            include_del = True

    try:
        result = read_docx(filepath, fmt, include_del)
        print(result)
    except FileNotFoundError:
        print(f"ERROR: File not found: {filepath}", file=sys.stderr)
        sys.exit(1)
    except zipfile.BadZipFile:
        print(f"ERROR: Not a valid .docx file (bad ZIP): {filepath}", file=sys.stderr)
        sys.exit(1)
    except ValueError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
