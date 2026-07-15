#!/usr/bin/env python3
"""Merge 10_final/*.md into a single study-article HTML document.

Usage: python build_study_html.py <run_dir>

Output: <project>/html/study_chapter_1.html
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from html import escape as h_escape


# ── Knuth Academic Theme CSS ──

KNUTH_CSS = r"""
:root {
  --bg: #faf8f5; --bg-card: #ffffff; --text: #1a1a1a; --text-secondary: #5a5a5a;
  --border: #d8d0c5; --accent: #2b5797; --accent-light: #e8eef5;
  --tag-def: #2b5797; --tag-thm: #6b3fa0; --tag-fmt: #1a7a3a; --tag-cau: #b8860b; --tag-exm: #b8860b;
  --tag-hl: #c0392b; --success: #1a7a3a; --radius: 4px;
  --font-serif: Georgia, 'Noto Serif SC', 'Songti SC', serif;
  --font-sans: 'Segoe UI', 'Noto Sans SC', 'PingFang SC', sans-serif;
  --font-mono: 'JetBrains Mono', 'Consolas', monospace;
}
[data-theme="dark"] {
  --bg: #1a1a2e; --bg-card: #16213e; --text: #e0e0e0; --text-secondary: #8899aa;
  --border: #2a3a5c; --accent: #4a8bd4; --accent-light: #1a2a4a;
  --tag-def: #4a8bd4; --tag-thm: #9b6fcf; --tag-fmt: #4caf7a; --tag-cau: #d4a030; --tag-exm: #d4a030;
  --tag-hl: #e74c3c; --success: #4caf7a;
}
*{margin:0;padding:0;box-sizing:border-box}
html{scroll-behavior:smooth}
body{
  font-family:var(--font-serif);background:var(--bg);color:var(--text);
  line-height:1.8;font-size:16px;text-align:justify;
}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
.container{max-width:860px;margin:0 auto;padding:0 24px}

.top-bar{
  background:var(--bg-card);border-bottom:1px solid var(--border);
  position:sticky;top:0;z-index:100;
  display:flex;align-items:center;justify-content:space-between;
  padding:12px 24px;font-family:var(--font-sans);font-size:13px;flex-wrap:wrap;gap:4px;
}
.top-bar .brand{font-weight:600}
.top-bar nav{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.top-bar nav a{padding:4px 10px;border-radius:3px;font-size:12px}
.theme-toggle{
  background:none;border:1px solid var(--border);color:var(--text);
  padding:4px 10px;cursor:pointer;font-size:12px;font-family:var(--font-sans);border-radius:3px;
}
.progress-bar{height:3px;background:var(--border);position:sticky;top:44px;z-index:99}
.progress-bar .fill{height:100%;background:var(--accent);width:0%;transition:width .2s}

h1{font-size:26px;font-weight:700;margin:32px 0 16px;border-bottom:2px solid var(--accent);padding-bottom:8px;font-family:var(--font-sans)}
h2{font-size:20px;font-weight:600;margin:28px 0 12px;font-family:var(--font-sans);color:var(--accent)}
h3{font-size:17px;font-weight:600;margin:20px 0 10px;font-family:var(--font-sans)}
h4{font-size:15px;font-weight:600;margin:16px 0 8px;font-family:var(--font-sans)}
p{margin-bottom:10px}
ul,ol{margin:6px 0 14px 22px}
li{margin-bottom:4px}

blockquote{
  border-left:3px solid var(--accent);padding:10px 16px;margin:14px 0;
  background:var(--accent-light)
}
code{
  font-family:var(--font-mono);background:#f0ece6;padding:2px 5px;font-size:0.88em;
  border-radius:3px;
}
pre{
  background:#f0ece6;padding:14px;overflow-x:auto;margin:14px 0;font-size:13px;
  border-radius:4px;
}
pre code{padding:0;background:transparent}
table{width:100%;border-collapse:collapse;margin:14px 0;font-family:var(--font-sans);font-size:14px}
th,td{border:1px solid var(--border);padding:8px 12px;text-align:left}
th{background:var(--accent-light);font-weight:600}
tr:nth-child(even){background:rgba(0,0,0,0.015)}

.knowledge-card{border:1px solid var(--border);margin:16px 0;page-break-inside:avoid;border-radius:4px;overflow:hidden}
.knowledge-card .card-header{padding:10px 14px;font-weight:600;font-size:15px;border-bottom:1px solid var(--border);font-family:var(--font-sans)}
.knowledge-card .card-body{padding:14px}
.knowledge-card .card-body p:last-child{margin-bottom:0}
.knowledge-card.type-def .card-header{background:var(--accent-light);border-left:3px solid var(--tag-def)}
.knowledge-card.type-thm .card-header{background:#f0ebf5;border-left:3px solid var(--tag-thm)}
.knowledge-card.type-definition .card-header{background:var(--accent-light);border-left:3px solid var(--tag-def)}
.knowledge-card.type-theorem .card-header{background:#f0ebf5;border-left:3px solid var(--tag-thm)}
.knowledge-card.type-proposition .card-header{background:#e8f5ed;border-left:3px solid var(--tag-fmt)}
.knowledge-card.type-exm .card-header{background:#fef9e7;border-left:3px solid var(--tag-exm)}
.knowledge-card.type-example .card-header{background:#fef9e7;border-left:3px solid var(--tag-exm)}

.key-points{margin:20px 0}
.key-point{padding:10px 14px;margin:6px 0;border-radius:4px}
.key-point.highlight{background:#fdecea;border-left:3px solid var(--tag-hl)}
.key-point.important{background:var(--accent-light);border-left:3px solid var(--accent)}
.key-point.warning{background:#fef9e7;border-left:3px solid var(--tag-cau)}

.summary-box{background:#e8f5ed;padding:16px 20px;margin:20px 0;border-left:3px solid var(--success);border-radius:4px}

.self-test{margin:20px 0}
.self-test details{border:1px solid var(--border);padding:10px 14px;margin:6px 0;border-radius:4px}
.self-test summary{font-weight:600;cursor:pointer;font-family:var(--font-sans)}
.self-test .answer{margin-top:8px;padding:8px 12px;background:var(--accent-light);font-size:15px;border-radius:4px}

.section-nav{display:flex;justify-content:space-between;padding:20px 0;margin-top:28px;border-top:1px solid var(--border);font-family:var(--font-sans)}
.breadcrumb{padding:14px 0;font-size:13px;color:var(--text-secondary);border-bottom:1px solid var(--border);margin-bottom:20px;font-family:var(--font-sans)}
.hero{text-align:center;padding:48px 0 32px}
.hero h1{font-size:30px;border:none;margin-bottom:8px}
.hero .subtitle{color:var(--text-secondary);font-size:17px}
.pills{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:16px 0;font-family:var(--font-sans)}
.pill{background:var(--accent-light);padding:4px 12px;border-radius:16px;font-size:13px;color:var(--accent)}

.toc{margin:28px 0}
.toc details{margin:4px 0;border:1px solid var(--border);border-radius:4px;overflow:hidden}
.toc summary{padding:10px 14px;background:var(--accent-light);cursor:pointer;font-weight:600;font-family:var(--font-sans)}
.toc .section-list{padding:8px 0 8px 20px}
.toc .section-list a{display:block;padding:5px 10px;font-size:14px}

.search-box{width:100%;max-width:400px;margin:16px auto;display:block;padding:10px 14px;border:1px solid var(--border);font-size:14px;background:var(--bg-card);color:var(--text);font-family:var(--font-serif);border-radius:4px}

.katex{font-size:1.08em}
.katex-display{overflow-x:auto;overflow-y:hidden;padding:6px 0}
.math{font-family:"Cambria Math","STIX Two Math","Latin Modern Math",serif}

.back-to-top{
  position:fixed;bottom:24px;right:24px;z-index:200;
  background:var(--accent);color:#fff;border:none;border-radius:50%;
  width:40px;height:40px;cursor:pointer;font-size:20px;display:none;
  box-shadow:0 2px 8px rgba(0,0,0,0.2)
}
.back-to-top.show{display:block}

.audit-badge{display:inline-block;background:var(--success);color:#fff;padding:2px 10px;border-radius:12px;font-size:12px;font-family:var(--font-sans)}

@media print{
  .top-bar,.section-nav,.back-to-top,.theme-toggle,.search-box{display:none!important}
  body{font-size:11pt}
  .knowledge-card{break-inside:avoid}
  .self-test details{border:none}
  .self-test .answer{display:block!important}
}
@media(max-width:640px){
  body{font-size:15px}
  .top-bar{flex-direction:column;align-items:flex-start}
  .hero h1{font-size:24px}
}
"""

KNUTH_JS = r"""
<script>
(function(){
  var t = localStorage.getItem('study-theme');
  if(t === 'dark') document.documentElement.setAttribute('data-theme','dark');
})();
function toggleTheme(){
  var d = document.documentElement;
  var isDark = d.getAttribute('data-theme') === 'dark';
  d.setAttribute('data-theme', isDark ? '' : 'dark');
  localStorage.setItem('study-theme', isDark ? '' : 'dark');
}
window.addEventListener('scroll', function(){
  var h = document.documentElement.scrollHeight - window.innerHeight;
  if(h <= 0) return;
  var pct = (window.scrollY / h * 100).toFixed(1);
  var bar = document.querySelector('.progress-bar .fill');
  if(bar) bar.style.width = pct + '%';
  var btt = document.querySelector('.back-to-top');
  if(btt) btt.classList.toggle('show', window.scrollY > 400);
});
function searchTree(q){
  q = q.toLowerCase();
  document.querySelectorAll('.toc .section-list a').forEach(function(a){
    a.style.display = a.textContent.toLowerCase().includes(q) ? 'block' : 'none';
  });
}
</script>
"""


# ── Markdown → HTML Converter ──────────────────────────────


def inline_math(text: str) -> str:
    """Process inline content: protect $...$, escape non-math, apply bold/code."""
    math_parts = []
    def _capture_math(m):
        math_parts.append(m.group(1))
        return f"\x00MATH{len(math_parts)-1}\x00"
    text = re.sub(r'\$([^$]+)\$', _capture_math, text)
    text = h_escape(text)
    for i, m in enumerate(math_parts):
        text = text.replace(f"\x00MATH{i}\x00", f"${m}$")
    text = re.sub(r'\*\*([^*]+)\*\*', r'<strong>\1</strong>', text)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    return text


def md_to_html(text: str) -> str:
    """Convert simplified Markdown to HTML blocks."""
    lines = text.split("\n")
    out = []
    in_list = False
    in_details = False
    list_type = None

    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # Skip YAML front matter
        if i == 0 and stripped == "---":
            i += 1
            while i < len(lines) and lines[i].strip() != "---":
                i += 1
            i += 1
            continue

        # Display math $$...$$
        if stripped == "$$":
            block = ["$$"]
            i += 1
            while i < len(lines):
                block.append(lines[i])
                if lines[i].strip() == "$$":
                    break
                i += 1
            math_src = "\n".join(block)
            # Extract content between first and last $$
            parts = math_src.split("$$")
            content = parts[1].strip() if len(parts) >= 3 else ""
            out.append(f'\n<div class="math display">$$\n{content}\n$$</div>\n')
            i += 1
            continue

        # Headings
        m = re.match(r"^(#{1,4})\s+(.+)$", line)
        if m:
            level = len(m.group(1))
            title = inline_math(m.group(2).strip())
            out.append(f"<h{level}>{title}</h{level}>")
            i += 1
            continue

        # Blockquote
        if stripped.startswith(">"):
            content = inline_math(stripped[1:].strip())
            out.append(f"<blockquote>{content}</blockquote>")
            i += 1
            continue

        # Horizontal rule
        if stripped == "---":
            if in_list:
                out.append(f"</{list_type}>")
                in_list = False
            out.append("<hr>")
            i += 1
            continue

        # Empty line
        if not stripped:
            if in_list:
                out.append(f"</{list_type}>")
                in_list = False
            i += 1
            continue

        # Details/Summary (pass through raw)
        if stripped.startswith("<details") or stripped.startswith("<summary"):
            # Find the closing </details>
            block = []
            while i < len(lines):
                block.append(lines[i])
                if "</details>" in lines[i]:
                    break
                i += 1
            out.append("\n".join(block))
            i += 1
            continue

        # Unordered list
        if stripped.startswith("- "):
            if not in_list or list_type != "ul":
                if in_list:
                    out.append(f"</{list_type}>")
                out.append("<ul>")
                in_list = True
                list_type = "ul"
            content = inline_math(stripped[2:])
            out.append(f"<li>{content}</li>")
            i += 1
            continue
        elif in_list and list_type == "ul":
            out.append("</ul>")
            in_list = False
            continue

        # Ordered list
        if re.match(r"^\d+[\.\)]\s+", stripped):
            if not in_list or list_type != "ol":
                if in_list:
                    out.append(f"</{list_type}>")
                out.append("<ol>")
                in_list = True
                list_type = "ol"
            content = inline_math(re.sub(r"^\d+[\.\)]\s+", "", stripped))
            out.append(f"<li>{content}</li>")
            i += 1
            continue
        elif in_list and list_type == "ol":
            out.append("</ol>")
            in_list = False
            continue

        # Table
        if "|" in line and stripped.startswith("|"):
            rows = []
            while i < len(lines) and "|" in lines[i]:
                rows.append(lines[i])
                i += 1
            out.append(_table_to_html(rows))
            continue

        # Paragraph
        out.append(f"<p>{inline_math(stripped)}</p>")
        i += 1

    if in_list:
        out.append(f"</{list_type}>")
    return "\n".join(out)


def _table_to_html(rows: list[str]) -> str:
    """Convert markdown table rows to HTML."""
    if len(rows) < 2:
        return "\n".join(rows)
    header = [c.strip() for c in rows[0].strip("|").split("|")]
    html = ["<table><thead><tr>"]
    for h in header:
        html.append(f"<th>{inline_math(h)}</th>")
    html.append("</tr></thead><tbody>")
    for row in rows[2:]:
        cells = [c.strip() for c in row.strip("|").split("|")]
        html.append("<tr>")
        for c in cells:
            html.append(f"<td>{inline_math(c)}</td>")
        html.append("</tr>")
    html.append("</tbody></table>")
    return "\n".join(html)


# ── Page shell ─────────────────────────────────────────────


def page_shell(title: str, body: str) -> str:
    """Wrap in full HTML with Knuth theme."""
    return f'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{h_escape(title)} — 近世代数学习包</title>
<style>{KNUTH_CSS}</style>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"
  onload="renderMathInElement(document.body,{{
    delimiters:[
      {{left:'$$',right:'$$',display:true}},
      {{left:'$',right:'$',display:false}}
    ],
    throwOnError:false
  }});"></script>
</head>
<body>
<div class="top-bar">
  <span class="brand">近世代数 学习包</span>
  <nav>
    <a href="#toc">目录</a>
    <a href="#section-1">§1.1</a>
    <a href="#section-2">§1.2</a>
    <a href="#section-3">§1.3</a>
    <a href="#section-4">§1.4</a>
    <a href="#section-5">§1.5</a>
    <a href="#section-6">§1.6</a>
    <a href="#section-7">§1.7</a>
  </nav>
  <button class="theme-toggle" onclick="toggleTheme()">🌓 主题</button>
</div>
<div class="progress-bar"><div class="fill"></div></div>
<button class="back-to-top" onclick="window.scrollTo({{top:0,behavior:'smooth'}})">↑</button>
<div class="container">
{body}
</div>
{KNUTH_JS}
</body>
</html>'''


# ── Convert a single .md file to HTML body content ─────────


def convert_md_file(path: Path) -> tuple[str, str, str]:
    """Read a .md file, return (section_id, title, html_body)."""
    raw = path.read_text(encoding="utf-8")

    # Extract section_id from front matter
    sec_id = ""
    m = re.search(r"section_id:\s*\"?([^\"]+)\"?", raw)
    if m:
        sec_id = m.group(1)

    # Extract title from first h1
    title = ""
    m = re.search(r"^#\s+(.+)$", raw, re.MULTILINE)
    if m:
        title = m.group(1).strip()

    # Extract concept cards with type info, then convert to HTML
    # Process the file section by section
    html = md_to_html(raw)

    return sec_id, title, html


def enhance_cards(html: str) -> str:
    """Wrap concept card sections in knowledge-card divs."""
    # Match ### Title followed by `id` · type · p.NNNN
    def _wrap_card(m):
        title = m.group(1)
        meta = m.group(2)
        # Extract type from meta line
        ctype = "definition"
        t_match = re.search(r"·\s*(\w+)\s*·", meta)
        if t_match:
            ctype = t_match.group(1).strip()
        return f'<div class="knowledge-card type-{ctype}">' \
               f'<div class="card-header">{h_escape(title)}</div>' \
               f'<div class="card-body">'

    html = re.sub(
        r'<h3>([^<]+)</h3>\s*<p>`([^`]+)`\s*·\s*([^<]+)</p>',
        lambda m: _wrap_card(m) + f'<p><code>{h_escape(m.group(2))}</code> · {m.group(3)}</p>',
        html
    )

    # Close card divs — concept cards end before --- or next h3 or h2
    html = re.sub(r'(</div>\s*)(<hr\s*/?>)', r'\1</div>\2', html)
    html = re.sub(r'(</div>\s*)(<h[23])', r'\1</div>\2', html)

    # Handle cards that end at the end of section or next h2
    # After each card's body content (the list items, p tags), close the card
    html = re.sub(
        r'(</ul>\s*)(?=<h[23]|<hr)',
        r'\1</div></div>\n',
        html
    )
    html = re.sub(
        r'(</p>\s*)(?=<h[23]|<hr)',
        r'\1</div></div>\n',
        html
    )

    return html


# ── Main ────────────────────────────────────────────────────


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python build_study_html.py <run_dir>")
        sys.exit(1)

    run_dir = Path(sys.argv[1]).expanduser().resolve()
    final_dir = run_dir / "10_final"

    if not final_dir.is_dir():
        print(f"Error: 10_final/ not found in {run_dir}")
        sys.exit(1)

    # Read all section .md files
    md_files = sorted(final_dir.glob("chapter_sec_*.md"))
    if not md_files:
        print("Error: no chapter_sec_*.md files found in 10_final/")
        sys.exit(1)

    sections = []
    for fp in md_files:
        sec_id, title, html_body = convert_md_file(fp)
        sections.append((sec_id, title, html_body))

    # ── Build the combined HTML body ──

    body_parts = []

    # Hero section
    total_cards = 0
    for _, title, html_body in sections:
        total_cards += html_body.count("knowledge-card")
    body_parts.append(f'''
<div class="hero">
  <h1>第 1 章 群论基础</h1>
  <p class="subtitle">近世代数学习包 · 半群 → 群 → 子群 → 同态 → 置换 → 陪集 → 正规子群 → 同态基本定理</p>
  <div class="pills">
    <span class="pill">{len(sections)} 节</span>
    <span class="pill">{total_cards} 概念卡</span>
    <span class="pill">审计 96/100</span>
  </div>
</div>
''')

    # Search
    body_parts.append('<input class="search-box" type="text" placeholder="搜索章节名称..." oninput="searchTree(this.value)">')

    # Table of Contents
    body_parts.append('<div class="toc" id="toc">')
    body_parts.append('<details open>')
    body_parts.append('<summary>📖 目录</summary>')
    body_parts.append('<div class="section-list">')
    for i, (sec_id, title, _) in enumerate(sections, 1):
        short_title = title.split("+")[0].strip() if "+" in title else title
        body_parts.append(f'<a href="#section-{i}">§1.{i} {short_title}</a>')
    body_parts.append('</div></details>')
    body_parts.append('</div>')

    body_parts.append("<hr>")

    # Section content
    for i, (sec_id, title, html_body) in enumerate(sections, 1):
        # Extract just the content after the h1 (skip document title which can be long)
        # Remove the h1 from the body since we'll add our own section header
        body_clean = re.sub(r'^<h1>.*?</h1>\s*', '', html_body, count=1)

        # Wrap section in an anchor div
        body_parts.append(f'<div id="section-{i}">')
        body_parts.append(f'<h2>§1.{i} {title.split("+")[0].strip()}</h2>')
        body_parts.append(body_clean)
        body_parts.append('</div>')
        body_parts.append('<hr>')

    # Footer
    body_parts.append('''
<div class="section-nav">
  <span>回到 <a href="#toc">目录 ↑</a></span>
  <span>第 1 章 · 共 7 节</span>
</div>
''')

    full_body = "\n".join(body_parts)

    # ── Assemble final HTML ──
    html = page_shell("第1章 群论基础 近世代数", full_body)

    # Write to project/html/
    project_dir = run_dir.parent
    html_dir = project_dir / "html"
    html_dir.mkdir(parents=True, exist_ok=True)

    out_path = html_dir / "chapter-1.html"
    out_path.write_text(html, encoding="utf-8")

    # Also write to run_dir/html/
    run_html_dir = run_dir / "html"
    run_html_dir.mkdir(parents=True, exist_ok=True)
    (run_html_dir / "chapter-1.html").write_text(html, encoding="utf-8")

    print(f"✅ Study article HTML generated:")
    print(f"   {out_path}")
    print(f"   Size: {len(html):,} bytes")
    print(f"   Sections: {len(sections)}")

    # Dead link check
    errors = []
    for link in re.findall(r'href="([^"]+)"', html):
        if link.startswith(("http", "#", "//", "javascript:")):
            continue
        target = link.split("#")[0]
        if not target:
            continue
        target_path = (out_path.parent / target).resolve()
        if not target_path.exists():
            errors.append(f"dead -> {link}")
    if errors:
        print(f"   Dead links: {len(errors)}")
        for e in errors[:5]:
            print(f"     {e}")
    else:
        print(f"   Dead links: 0 ✓")


if __name__ == "__main__":
    main()
