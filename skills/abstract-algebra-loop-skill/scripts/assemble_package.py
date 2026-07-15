#!/usr/bin/env python3
"""Assemble all scattered artifacts into spec-compliant Markdown documents.

Produces one detailed Markdown document per section (e.g. chapter_1.1.md),
plus a full_book.md that concatenates all sections.

All outputs conform to specs/md_output_spec.md.

Usage:
    python scripts/assemble_package.py <run_dir>

Input (run_dir):
    02_structured/*.json          section/chapter structure
    03_concepts/concept_cards.yaml  concept cards
    04_graph/algebra_graph.json     knowledge graph
    05_lessons/lesson_notes.md      lesson explanations
    06_examples/worked_examples.jsonl
    07_exercises/exercises.jsonl + solutions_rubric.jsonl
    08_review/audit_report.md + error_log.csv

Output (run_dir):
    10_final/
      chapter_{section_id}.md     each section's spec-compliant document
      full_book.md                all sections concatenated (spec-compliant)
"""
from __future__ import annotations

import json
import sys
import re
import yaml
from pathlib import Path
from datetime import datetime


# ── Constants ──────────────────────────────────────────────

DIFFICULTY_STARS = {1: "⭐", 2: "⭐⭐", 3: "⭐⭐⭐", 4: "⭐⭐⭐⭐", 5: "⭐⭐⭐⭐⭐"}


# ── Helpers ───────────────────────────────────────────────

def load_text(p: Path) -> str:
    return p.read_text(encoding="utf-8") if p.exists() else ""


def load_jsonl(p: Path) -> list[dict]:
    if not p.exists():
        return []
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()]


def section_key(name: str) -> str:
    """Extract a sorting key from a section name like '1.1 半群' or 'sec_1.1_semigroup'."""
    m = re.search(r"(\d+(?:[\._]\d+)*)", name)
    return m.group(1) if m else name


def safe_fn(s: str) -> str:
    return re.sub(r'[\\/:*?"<>|]', "", s).strip()[:60]


def fmt_yaml_value(v) -> str:
    """Format a value for YAML front matter (handles multiline/nested)."""
    if isinstance(v, str):
        if "\n" in v or ":" in v or "#" in v:
            return f'"{v}"'
        return v
    if isinstance(v, (list, dict)):
        return json.dumps(v, ensure_ascii=False)
    return str(v)


def collect_ocr_risks(cards: list[dict]) -> list[dict]:
    """Collect OCR risk items from concept cards for front matter."""
    risks = []
    for c in cards:
        src = c.get("source", {})
        risk = c.get("ocr_risk", "low")
        if risk in ("medium", "high"):
            risks.append({
                "page": src.get("page", "?"),
                "item": c.get("title", c.get("id", "?")),
                "risk": risk,
                "note": c.get("ocr_note", ""),
            })
    return risks


def get_concept_ids(cards: list[dict]) -> list[str]:
    return [c["id"] for c in cards if c.get("id")]


def get_prerequisites(cards: list[dict]) -> list[str]:
    prereqs = set()
    for c in cards:
        for p in c.get("prerequisites", []):
            prereqs.add(p)
    return sorted(prereqs)


# ── Section structure discovery ───────────────────────────

def discover_sections(run_dir: Path) -> list[dict]:
    """Read 02_structured/*.json to learn what sections exist."""
    struct_dir = run_dir / "02_structured"
    sections = []
    if not struct_dir.is_dir():
        return sections

    for fp in sorted(struct_dir.glob("*.json")):
        try:
            data = json.loads(fp.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue

        if "sections" in data:
            for s in data["sections"]:
                sec_id = s.get("id") or s.get("title", fp.stem)
                src = s.get("source", {})
                sections.append({
                    "id": sec_id,
                    "title": s.get("title", ""),
                    "file": src.get("file", ""),
                    "page_start": src.get("page_start", ""),
                    "page_end": src.get("page_end", ""),
                    "block_count": s.get("block_count", 0),
                    "key_concepts": s.get("key_concepts", []),
                })
        elif "document_title" in data:
            for s in data.get("sections", []):
                sec_id = s.get("id") or fp.stem
                src = s.get("source", {})
                sections.append({
                    "id": sec_id,
                    "title": s.get("title", ""),
                    "file": src.get("file", ""),
                    "page_start": src.get("page_start", ""),
                    "page_end": src.get("page_end", ""),
                    "block_count": len(s.get("blocks", [])),
                    "key_concepts": [b.get("id") for b in s.get("blocks", []) if b.get("type") in ("definition", "theorem")],
                })
    return sections


# ── Artifact filtering ────────────────────────────────────

def matches_section(item: dict, sec_id: str, sec_file: str, sec_title: str) -> bool:
    """Check if an artifact belongs to a given section."""
    src = item.get("source", {})
    if src.get("section") and (src["section"] == sec_title or src["section"] in sec_id):
        return True
    if src.get("file") and sec_file and sec_file in src["file"]:
        return True
    cid = item.get("concept_id", item.get("id", ""))
    sec_short = sec_id.split(".")[-1] if "." in sec_id else sec_id
    if sec_short and (cid.startswith(sec_short + ".") or cid.startswith(sec_id + ".")):
        return True
    return False


# ── Difficulty stars ──────────────────────────────────────

def difficulty_str(d: int | str) -> str:
    """Convert numeric difficulty to star string."""
    try:
        return DIFFICULTY_STARS.get(int(d), f"难度 {d}")
    except (ValueError, TypeError):
        return str(d)


# ── Page range helper ─────────────────────────────────────

def page_str(src: dict) -> str:
    """Format page range from source dict."""
    ps = src.get("page_start", src.get("page", ""))
    pe = src.get("page_end", "")
    if ps and pe and ps != pe:
        return f"p.{ps}-{pe}"
    elif ps:
        return f"p.{ps}"
    return "p.unknown"


# ── Per-section document builder ──────────────────────────

def build_section_doc(
    sec: dict,
    run_name: str,
    project: str,
    cards: list,
    graph: dict,
    lessons: str,
    examples: list,
    exercises: list,
    solutions: list,
    audit: str,
    error_csv: str,
) -> str:
    """Compose a spec-compliant Markdown document for one section."""
    sec_id = sec["id"]
    sec_title = sec["title"]
    sec_file = sec.get("file", "")
    lines = []

    # ── Filter artifacts for this section ──
    sec_cards = [c for c in cards if matches_section(c, sec_id, sec_file, sec.get("title", ""))]
    if not sec_cards and len(cards) <= 5:
        sec_cards = cards  # fallback
    sec_examples = [ex for ex in examples if matches_section(ex, sec_id, sec_file, sec.get("title", ""))]
    if not sec_examples and len(examples) <= 10:
        sec_examples = examples
    sec_exercises = [ex for ex in exercises if matches_section(ex, sec_id, sec_file, sec.get("title", ""))]
    if not sec_exercises and len(exercises) <= 15:
        sec_exercises = exercises

    # ── Collect metadata ──
    concept_ids = get_concept_ids(sec_cards)
    prereqs = get_prerequisites(sec_cards)
    ocr_risks = [r for r in collect_ocr_risks(sec_cards) if r["risk"] in ("medium", "high")]

    # ============================================================
    # Front matter (per spec 2.1)
    # ============================================================
    lines.append("---")
    lines.append(f'section_id: "{sec_id}"')
    lines.append(f'section_title: "{sec_title}"')
    lines.append('type: "section"')
    lines.append('lang: "zh-CN"')
    if sec_file:
        lines.append(f'source_file: "{sec_file}"')
    ps = sec.get("page_start", "")
    pe = sec.get("page_end", "")
    ps_str = str(ps) if ps else ""
    pe_str = str(pe) if pe else ""
    if ps_str:
        lines.append(f'source_pages: "{ps_str}{"-"+pe_str if pe_str and pe_str != ps_str else ""}"')
    lines.append(f'run_id: "{run_name}"')
    lines.append(f'generated_at: "{datetime.now().isoformat()}"')
    lines.append('generator: "abstract_algebra_loop_skill"')
    if concept_ids:
        lines.append(f"concept_ids: {json.dumps(concept_ids, ensure_ascii=False)}")
    if prereqs:
        lines.append(f"prerequisites: {json.dumps(prereqs, ensure_ascii=False)}")
    lines.append('teacher_review: "needs_review"')
    if ocr_risks:
        lines.append(f"ocr_risks: {json.dumps(ocr_risks, ensure_ascii=False)}")
    lines.append("---")
    lines.append("")

    # ============================================================
    # h1 title — only one per file (per spec 3)
    # ============================================================
    lines.append(f"# {sec_title}")
    lines.append("")
    md_pages = page_str({"page_start": ps, "page_end": pe})
    lines.append(f"> 源文件: `{sec_file or '?'}` · {md_pages}")
    lines.append(f"> 运行 ID: `{run_name}` · 生成时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    if concept_ids:
        lines.append(f"> 关键概念: {', '.join(f'`{c}`' for c in concept_ids)}")
    if ocr_risks:
        for r in ocr_risks:
            lines.append(f"> ⚠️ OCR 风险: {r['item']} ({r['risk']}) — {r.get('note', '')}")
    lines.append("")

    # ============================================================
    # Table of contents (per spec 12 — for long docs)
    # ============================================================
    if len(sec_cards) + len(sec_examples) + len(sec_exercises) >= 10:
        lines.append("## 目录")
        lines.append("")
        sections_present = []
        if sec_cards:
            sections_present.append("- [概念卡片](#概念卡片)")
        if lessons.strip():
            sections_present.append("- [讲解](#讲解)")
        if sec_examples:
            sections_present.append("- [例题](#例题)")
        if sec_exercises:
            sections_present.append("- [习题与解答](#习题与解答)")
        lines.extend(sections_present)
        lines.append("")

    # ============================================================
    # Learning objectives (per spec 11)
    # ============================================================
    lines.append("## 学习目标")
    lines.append("")
    for c in sec_cards:
        lines.append(f"- 掌握 [{c.get('title', c.get('id', '?'))}](#{c.get('id', '')})")
    lines.append("")

    # ============================================================
    # Concept cards (per spec 6)
    # ============================================================
    if sec_cards:
        lines.append("## 概念卡片")
        lines.append("")
        for c in sec_cards:
            cid = c.get("id", "?")
            ctype = c.get("type", "定义")
            cp = page_str(c.get("source", {}))
            lines.append(f"### {c.get('title', cid)}")
            lines.append("")
            lines.append(f"`{cid}` · {ctype} · {cp}\n")
            # Statement
            st = c.get("statement", "")
            if st:
                lines.append("**陈述**：" + st)
                lines.append("")
            # Advanced notes
            adv = c.get("advanced_notes", "")
            if adv:
                lines.append(f"**[进阶]** {adv}")
                lines.append("")
            # Prerequisites
            prereqs_c = c.get("prerequisites", [])
            if prereqs_c:
                lines.append("**先决条件**：" + ", ".join(f"`{p}`" for p in prereqs_c))
                lines.append("")
            # Examples
            exs = c.get("examples", [])
            if exs:
                lines.append("**正向例**：")
                for e in exs:
                    lines.append(f"- {e}")
                lines.append("")
            # Non-examples
            nxs = c.get("non_examples", [])
            if nxs:
                lines.append("**反例**：")
                for e in nxs:
                    lines.append(f"- {e}")
                lines.append("")
            # Common mistakes
            cms = c.get("common_mistakes", [])
            if cms:
                lines.append("**常见错误**：")
                for e in cms:
                    lines.append(f"- {e}")
                lines.append("")
            lines.append("---")
            lines.append("")

    # ============================================================
    # Lessons (per spec 3 — lessons may have their own #, which we
    # demote to ## to maintain hierarchy)
    # ============================================================
    if lessons.strip():
        lines.append("## 讲解")
        lines.append("")
        # Demote any h1 in the lesson text to h2
        lesson_text = re.sub(r"(?m)^# ", "## ", lessons)
        lines.append(lesson_text)
        lines.append("")
        lines.append("---")
        lines.append("")

    # ============================================================
    # Worked examples
    # ============================================================
    if sec_examples:
        lines.append("## 例题")
        lines.append("")
        for i, ex in enumerate(sec_examples, 1):
            src_label = "源文档例题" if ex.get("source_example") else "新增例题"
            lines.append(f"### 例 {i} {ex.get('title', '')}  [{src_label}]")
            lines.append("")
            lines.append(f"`{ex.get('concept_id', '?')}`\n")
            lines.append(ex.get("question", ""))
            lines.append("")
            strat = ex.get("strategy", "")
            if strat:
                lines.append(f"**思路**：{strat}")
                lines.append("")
            steps = ex.get("steps", [])
            if steps:
                lines.append("**逐步解答**：")
                for s in steps:
                    if isinstance(s, dict):
                        lines.append(f"- {s.get('step', '')}")
                    else:
                        lines.append(f"- {s}")
                lines.append("")
            errors = ex.get("common_errors", [])
            if errors:
                lines.append("**常见错误**：" + "; ".join(errors))
                lines.append("")
            lines.append("---")
            lines.append("")

    # ============================================================
    # Exercises with folding answers (per spec 7)
    # ============================================================
    if sec_exercises:
        lines.append("## 习题与解答")
        lines.append("")
        # Index table
        lines.append("| 难度 | 题号 | 标题 |")
        lines.append("|------|------|------|")
        for ex in sec_exercises:
            d = difficulty_str(ex.get("difficulty", ex.get("level", "?")))
            lines.append(f"| {d} | `{ex.get('id', '?')}` | {ex.get('title', '')} |")
        lines.append("")

        for ex in sec_exercises:
            ex_id = ex.get("id", "?")
            ex_title = ex.get("title", "")
            d = difficulty_str(ex.get("difficulty", ex.get("level", "?")))
            lines.append(f"#### 练习 {ex_id}")
            lines.append("")
            lines.append(f"`{ex_id}` · {d} · 概念: `{ex.get('concept_id', '?')}`")
            lines.append("")
            lines.append(ex.get("question", ""))
            lines.append("")
            prereqs_ex = ex.get("prerequisites", [])
            if prereqs_ex:
                lines.append("**先决条件**：" + ", ".join(f"`{p}`" for p in prereqs_ex))
                lines.append("")

            # Solution with folding
            sol = next((s for s in solutions if s.get("exercise_id") == ex_id), None)
            lines.append("<details>")
            lines.append("<summary>点击查看答案</summary>")
            lines.append("")
            if sol:
                sol_text = sol.get("solution", "")
                if sol_text:
                    lines.append(f"**解答**：{sol_text}")
                    lines.append("")
                # Rubric
                rubric = sol.get("rubric", {})
                if rubric:
                    lines.append("**评分量规**：")
                    for grade in ("A", "B", "C", "D", "E"):
                        desc = rubric.get(grade, "")
                        if desc:
                            lines.append(f"- [{grade}] {desc}")
                    lines.append("")
            lines.append("</details>")
            lines.append("")
            lines.append("---")
            lines.append("")

    # ============================================================
    # Audit (optional, included verbatim but demoted)
    # ============================================================
    if audit.strip():
        lines.append("## 审计报告")
        lines.append("")
        audit_text = re.sub(r"(?m)^# ", "### ", audit)
        lines.append(audit_text)
        lines.append("")

    if error_csv.strip():
        lines.append("## 错误日志")
        lines.append("")
        lines.append("```csv")
        lines.append(error_csv)
        lines.append("```")
        lines.append("")

    return "\n".join(lines)


# ── Chapter-level overview builder ──────────────────────────

def build_chapter_doc(
    chapter_id: str,
    chapter_title: str,
    sections: list[dict],
    run_name: str,
    project: str,
    cards: list,
    graph: dict,
) -> str:
    """Compose a spec-compliant chapter-level overview document (optional)."""
    lines = []
    source_files = list(set(s.get("file", "") for s in sections if s.get("file")))
    all_pages = [s.get("page_start", "") for s in sections if s.get("page_start")]
    all_concepts = get_concept_ids(cards)

    lines.append("---")
    lines.append(f'chapter_id: "{chapter_id}"')
    lines.append(f'chapter_title: "{chapter_title}"')
    lines.append('type: "chapter"')
    lines.append('lang: "zh-CN"')
    if source_files:
        lines.append(f"source_files: {json.dumps(source_files, ensure_ascii=False)}")
    if all_pages:
        lines.append(f'source_pages: "{min(all_pages)}-{max(all_pages)}"')
    lines.append(f'run_id: "{run_name}"')
    lines.append(f'generated_at: "{datetime.now().isoformat()}"')
    lines.append('generator: "abstract_algebra_loop_skill"')
    lines.append(f"section_count: {len(sections)}")
    lines.append(f"total_concept_cards: {len(cards)}")
    lines.append(f'total_exercises: ?')  # would need exercises passed in
    lines.append('teacher_review: "needs_review"')
    lines.append("---")
    lines.append("")

    lines.append(f"# {chapter_title}")
    lines.append("")
    lines.append(f"> 章节数: {len(sections)} · 概念卡片: {len(cards)}")
    lines.append(f"> 运行 ID: `{run_name}`")
    lines.append("")

    # Section overview
    lines.append("## 小节概览")
    lines.append("")
    lines.append("| 节号 | 标题 | 源文件 |")
    lines.append("|------|------|--------|")
    for i, s in enumerate(sections, 1):
        sec_title = s.get("title", f"第{i}节")
        sec_file = s.get("file", "").split("/")[-1] if s.get("file") else ""
        lines.append(f"| {i} | {sec_title} | `{sec_file}` |")
    lines.append("")

    # Knowledge graph overview
    if graph.get("nodes"):
        lines.append("## 知识图谱概览")
        lines.append("")
        lines.append(f"共 {len(graph['nodes'])} 个概念节点, {len(graph.get('edges', []))} 条关系边")
        lines.append("")
        for p in graph.get("learning_paths", []):
            steps = " → ".join(f"`{s}`" for s in p["steps"])
            lines.append(f"- **{p['name']}**: {steps}")
        lines.append("")

    return "\n".join(lines)


# ── Main ────────────────────────────────────────────────────

def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python scripts/assemble_package.py <run_dir>")
        sys.exit(1)

    run_dir = Path(sys.argv[1]).expanduser().resolve()
    if not run_dir.is_dir():
        print(f"Error: not a directory: {run_dir}")
        sys.exit(1)

    run_name = run_dir.name
    project = str(run_dir.parent.resolve())

    # ── Load all artifacts ──
    cards: list[dict] = []
    try:
        with open(run_dir / "03_concepts" / "concept_cards.yaml", encoding="utf-8") as f:
            cards = yaml.safe_load(f) or []
    except (FileNotFoundError, yaml.YAMLError):
        pass

    graph: dict = {}
    try:
        raw = load_text(run_dir / "04_graph" / "algebra_graph.json")
        if raw:
            graph = json.loads(raw)
    except json.JSONDecodeError:
        pass

    lessons = load_text(run_dir / "05_lessons" / "lesson_notes.md")
    examples = load_jsonl(run_dir / "06_examples" / "worked_examples.jsonl")
    exercises = load_jsonl(run_dir / "07_exercises" / "exercises.jsonl")
    solutions = load_jsonl(run_dir / "07_exercises" / "solutions_rubric.jsonl")
    audit = load_text(run_dir / "08_review" / "audit_report.md")
    error_csv = load_text(run_dir / "08_review" / "error_log.csv")

    # ── Discover sections ──
    sections = discover_sections(run_dir)
    if not sections:
        sections = [{
            "id": "full",
            "title": run_name,
            "file": "",
            "page_start": "",
            "page_end": "",
            "block_count": len(cards),
            "key_concepts": [],
        }]

    # ── Generate output ──
    out_dir = run_dir / "10_final"
    out_dir.mkdir(parents=True, exist_ok=True)

    chapter_docs: list[tuple[str, str, str]] = []

    for sec in sections:
        content = build_section_doc(
            sec, run_name, project, cards, graph, lessons,
            examples, exercises, solutions, audit, error_csv,
        )
        key = section_key(sec["id"])
        fn = f"chapter_{safe_fn(sec['id'])}.md"
        (out_dir / fn).write_text(content, encoding="utf-8")
        chapter_docs.append((key, fn, content))

    # ── full_book.md — spec-compliant ──
    total_ex = len(exercises)
    audit_score_match = re.search(r"得分率[：:]?\s*(\d+\.?\d*)%", audit) if audit else None
    audit_score = float(audit_score_match.group(1)) if audit_score_match else None

    full_lines = [
        "---",
        'type: "fullbook"',
        'lang: "zh-CN"',
        f'title: "近世代数笔记 — 学习包 ({run_name})"',
        f'run_id: "{run_name}"',
        f'generated_at: "{datetime.now().isoformat()}"',
        'generator: "abstract_algebra_loop_skill"',
        f"chapter_count: {len(set(s.get('id', '').split('.')[0] for s in sections if '.' in s.get('id', '')))}",
        f"section_count: {len(sections)}",
        f"total_concept_cards: {len(cards)}",
        f"total_exercises: {total_ex}",
    ]
    if audit_score is not None:
        full_lines.append(f"audit_score: {audit_score}")
    full_lines.append('teacher_review: "needs_review"')
    full_lines.append("---")
    full_lines.append("")
    full_lines.append(f"# 近世代数 — 全书汇总")
    full_lines.append("")
    full_lines.append(f"> 运行 ID: `{run_name}` · 生成时间: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    full_lines.append(f"> 章节: {len(sections)} · 概念卡片: {len(cards)} · 习题: {total_ex}")
    if audit_score is not None:
        full_lines.append(f"> 审计得分: {audit_score}%")
    full_lines.append("")

    # Table of contents
    full_lines.append("## 目录")
    full_lines.append("")
    for key, fn, _ in sorted(chapter_docs, key=lambda x: x[0]):
        full_lines.append(f"- [{fn}]({fn})")
    full_lines.append("")

    # Insert sections WITHOUT their individual front matter (to avoid duplication)
    for key, fn, content in sorted(chapter_docs, key=lambda x: x[0]):
        # Strip the front matter block from the section content
        body = re.sub(r"^---\n.*?\n---\n", "", content, count=1, flags=re.DOTALL)
        full_lines.append("---")
        full_lines.append("")
        full_lines.append(body)
        full_lines.append("")

    full_book = "\n".join(full_lines)
    (out_dir / "full_book.md").write_text(full_book, encoding="utf-8")

    # ── Remove old output.md ──
    old_out = out_dir / "output.md"
    if old_out.exists():
        old_out.unlink()

    # ── Report ──
    print()
    print("-" * 55)
    print(f"  Assembled spec-compliant learning documents:")
    print(f"    {out_dir}/")
    for key, fn, c in sorted(chapter_docs, key=lambda x: x[0]):
        lines = c.count("\n") + 1
        print(f"      {fn}  ({lines} lines)")
    print(f"      full_book.md  ({full_book.count(chr(10)) + 1} lines)")
    print(f"  Components: " + ", ".join(
        k for k, v in [
            ("cards", bool(cards)),
            ("graph", bool(graph)),
            ("lessons", bool(lessons)),
            ("examples", bool(examples)),
            ("exercises", bool(exercises)),
            ("audit", bool(audit)),
        ] if v
    ))
    print(f"  Conforms to: specs/md_output_spec.md")
    print("-" * 55)
    print()


if __name__ == "__main__":
    main()
