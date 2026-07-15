---
name: abstract_algebra_loop_engineering
description: 将近世代数/抽象代数的 OCR Markdown 笔记（来自 markitdown-ocr 的 pages/sections/chapters/fullbook 三层次产出）转化为可追溯学习资产：结构化整理 → 概念卡片 → 知识图谱 → 详解 → 例题 → 习题 → 解答 → 审计修复 → Markdown 汇总。触发场景：用户有近世代数/群论/环论 OCR 笔记，希望整理为可复习/可考试的学习资料。整合到 markitdown 工作流之后，作为「OCR → 学习包 → Markdown 汇总」流水线的中间环节。
---

# Abstract Algebra Loop Engineering Skill

Use this skill when the user has OCR-processed Markdown notes for abstract algebra / modern algebra / group theory / ring theory and wants to transform them into structured, teachable, assessable learning resources.

This skill is designed for Chinese STEM teaching workflows, but the schemas and prompts can be used in any language.

## Core principle

Do **not** summarize the whole note in one pass. Process a small section at a time and run a closed loop:

```text
raw OCR Markdown (markitdown-ocr 产出)
  ↓ Task 00   合并整理（pages → sections → chapters → fullbook 三层次）
  ↓ Task 01   清洗与归一化（保留页码与块类型）
  ↓ Task 02   结构化抽取（按 schema 切分为 block）
  ↓ Task 03   概念卡片（定义/定理/方法/反例）
  ↓ Task 04   知识图谱与学习路径
  ↓ Task 05   学生讲解 + 例题（含 positive/negative/transfer/proof 四类）
  ↓ Task 06   习题 + 解答 + 评分量规（A-E 五级）
  ↓ Task 07   审计（数学正确性/忠实度/OCR 风险/先决条件）
  ↓ 失败 → 修复（≤2 轮） → 复审
  ↓ 通过 → Task 08  final 章节/全书 Markdown 汇总
```

每个产物必须可追溯到源文件、源页码、源小节。

## 在整体工作流中的位置

```text
PDF/扫描笔记
  → markitdown-ocr（mimo_pdf_vision_ocr → assemble → translate → repair）
    ↓ 产出 pages/*.md
  → merge_book_structure.py（normalize + sections/chapters/fullbook）
    ↓ 产出 sections/*.md（推荐输入粒度）
  → ★ 本 skill 在此处接入 ★
    ↓ 产出 概念卡片/图谱/讲解/习题/解答/审计
  → scripts/assemble_package.py — 章节/全书 Markdown 汇总
  → 学生本地阅读 + 考前复习
```

## Non-negotiables

1. **Chunk small.** 处理一个小节、一个子小节或 3-5 页一次。绝不一次处理整本书一章，除非极短。
2. **Traceability first.** 每个定义、定理、概念卡片、示例、习题必须包含 `source.file`、`source.page`、`source.section`。
3. **Generation and audit must be separate.** 不信任首次生成。必须跑审计和修复闭环。
4. **No invented mathematics.** 系统可加教学解释、示例、反例、习题、常见错误，但**不得把未在原文出现的定理或结论归因到源**。
5. **Use schemas.** 主要产物必须通过 `schemas/` 下的 JSON Schema 校验。
6. **Flag OCR uncertainty.** 不静默修复不确定公式。标 `[疑似OCR错误]` 或 `ocr_risk: high`。
7. **Protect prerequisite order.** 习题与示例不得使用知识图谱中尚未出现的概念，除非明确标 `enrichment`。
8. **Repair loops have a cap.** 最多 2 轮自动修复，然后升级教师审核。
9. **Teacher final review.** 用于课堂的数学内容必须有教师审核步骤。
10. **Complete coverage — 全覆盖（新增）. 源文档中的每一个定义、定理、证明、例题、作业题都必须完整出现在输出中。不得以"相似""多余""重复"等理由跳过任何原文内容。进阶内容可以额外添加，但必须用 `[进阶]` 前缀与基础内容分离，且不得替换或压缩基础内容。**

## Required inputs

### 入口一（推荐）：markitdown-ocr 三层次输出

```text
<project>/
  pages/page_NNNN.md           # 单页 OCR（最细粒度）
  sections/NN-NN-title.md      # 小节（推荐输入粒度）
  chapters/NN-title.md         # 章节
  fullbook/00-book-full.md     # 全书
```

**默认处理粒度 = sections/**。一个 sections/*.md 文件对应一个学习包。

### 入口二（兼容）：单文件输入

```text
notes_ocr.md     # 含 `<!-- page: N -->` 标记的 OCR Markdown
```

### 推荐 OCR Markdown 格式

```markdown
<!-- page: 12 -->
## 第 2 章 群
### 2.1 群的定义
正文...
```

页码标记缺失时，使用近似 chunk ID 并设 `source.page = "unknown"`。

## Required outputs

完整学习包应包含。每次运行产出一个带时间戳的独立目录，避免覆盖：

```text
<project>/
  sections/                    # 输入（只读，不在此写入）
  run_2026-06-25_103000/       # ← 时间戳标记的单次运行目录
    00_raw_ocr/                # 原始 OCR（来自 markitdown）
    01_cleaned/                # 合并后小节/章节（可选）
    02_structured/sections.json
    03_concepts/concept_cards.yaml
    04_graph/algebra_graph.json
    05_lessons/lesson_notes.md
    06_examples/worked_examples.jsonl
    07_exercises/exercises.jsonl
    07_exercises/solutions_rubric.jsonl
    08_review/audit_report.md
    08_review/error_log.csv
    09_teacher_review/         # 教师审核记录
    10_final/
      chapter_{section_id}.md  # 每节一份完整知识文档
      full_book.md             # 全书汇总（含全部章节及交叉引用）
  run_2026-06-25_110000/       # ← 第二次运行，目录不同
    ...
```

**创建新运行**：
```bash
python scripts/scaffold_project.py /path/to/project
# 产出：/path/to/project/run_2026-06-25_103000/

# 自定义运行 ID（如用于对比实验）：
python scripts/scaffold_project.py /path/to/project --run-id experiment-v2
```

## Default workflow

每次运行自动创建独立目录（`run_{timestamp}/`），多个运行互不覆盖。

0. **创建运行目录** — `python scripts/scaffold_project.py <project>` 自动生成 `run_YYYY-MM-DD_HHMMSS/`
1. **Task 00** `tasks/00_merge_structure.md` — 若输入为 pages/，先调用 `merge_book_structure.py` 完成三层次结构化
2. **Task 01** `tasks/01_ingest_clean.md` — 选定粒度后清洗
3. **Task 02** `tasks/02_structure_extract.md` — 切分为结构化块
4. **Task 03** `tasks/03_concept_cards.md` — 提取概念卡片
5. **Task 04** `tasks/04_graph_learning_path.md` — 知识图谱与学习路径
6. **Task 05** `tasks/05_lessons_examples.md` — 讲解与例题
7. **Task 06** `tasks/06_exercises_solutions.md` — 习题与解答
8. **Task 07** `tasks/07_audit_repair.md` — 审计与修复（≤2 轮）
9. **Task 08** `tasks/08_student_feedback.md` — 学生反馈循环（可选）
10. **`scripts/assemble_package.py <run_dir>`** — 汇总全部产物为 `10_final/` 下的章节/全书 Markdown（遵循 `specs/md_output_spec.md` 格式规范）
11. **`scripts/validate_md.py <file_or_dir>`**（可选） — 校验 .md 产物是否符合 `specs/md_output_spec.md` 规范

## Output quality gates

学习包合格条件：

- 所有概念卡片含源引用
- 所有习题标识 concept ID 与先决条件
- 所有证明解答含完整逻辑链，不仅有结论
- 审计分 ≥ 85/100
- 致命数学错误数 = 0
- 所有高风险 OCR 公式标记为需复核
- 教师审核状态为 `reviewed` 或 `needs_review`，不得省略
- **内容覆盖率 = 100% — audit 的 `content_coverage.missing_items` 必须为空，不允许遗漏源文档中任何定义/定理/证明/例题/作业**
- **进阶内容与基础内容分离 — 所有非原文补充必须用 `[进阶]` 前缀，不得混入 `statement` 字段**
- **最终统一文档 `10_final/full_book.md` 存在且非空 — 下游处理入口**
- **最终 .md 产物通过 `specs/md_output_spec.md` 规范校验（运行 `scripts/validate_md.py <run_dir>/10_final/` 确认）**
  - Front matter 完整且 YAML 可解析
  - 标题层级合规（每文件恰好一个 `#`）
  - 数学公式定界符成对匹配
  - 概念卡片、习题格式标准化

## 🔴 CHECKPOINT · 两处强制用户确认

| 阶段 | 何时停止 | 确认内容 |
|------|---------|---------|
| **CK-1** Task 00 末尾 | 合并完成后 | sections/ 是否覆盖所有原书小节？是否需要 `--chapter-map` 调整章节切分？ |
| **CK-2** Task 03 末尾 | 概念卡片生成后 | 卡片 ID 命名是否符合教学惯例？prerequisites 是否完整？ |
| **CK-3** scripts/assemble_package.py 运行后 | 最终 .md 生成完成 | 运行 `validate_md.py` 确认输出合规；抽取 1-2 节检查 front matter、标题层级、公式定界符

## 反例与黑名单（不要做）

| 反模式 | 原因 | 替代做法 |
|--------|------|---------|
| 跳过 Task 00 直接接受 pages/ 单页作为输入 | 单页缺少小节标题，无法形成 learning path | 先合并到 sections/ 再处理 |
| 把 fullbook/00-book-full.md 作为单次输入 | 违反"chunk small"原则，token 超限风险高且审计失败率高 | 按 sections/ 逐个处理 |
| 不跑 Task 07 审计直接做最终汇总 | 数学错误流入最终文档，错误放大 | 审计通过率 ≥ 85 才进入汇总 |
| 在概念卡片里塞"教学点评"或"考试技巧" | 污染 source 引用，混淆"原文本有什么"和"系统额外加了什么" | 教学点评进 lessons/，原文本保持纯净 |
| 直接覆盖合并后的 sections/ 文件 | 丢失原始 OCR 溯源链 | 永远保留 pages/ 与 sections/ 两份 |
| **遗漏原文中的定义/定理/例题/作业（内容覆盖不全）** | **违反 Non-negotiable #10，审计扣 30 分，学习包不合格** | **audit 中逐项核对 content_coverage 清单，遗漏内容必须补全** |
| **把进阶内容直接写入卡片 `statement` 字段而不标记 `[进阶]`** | **学生无法区分"原文有什么"和"系统添加了什么"** | **进阶内容放 `advanced_notes` 字段或用 `[进阶]` 前缀，`statement` 保留原文** |
| **用"概括"代替原文引用（如"定理1说明了单位元的唯一性"代替完整定理文本）** | **丢失原文精确表述，学生无法按原文复习** | **先逐字引用原文，再写讲解/概括** |
| **最终 .md 产物不通过 validate_md.py 校验** | **下游工具（study-article、beautiful-article 等）无法可靠消费** | **运行 `scripts/validate_md.py` 检查并修复问题后再发布** |
| **10_final/ 中 .md 文件缺少 front matter 或标题层级错误** | **导致下游解析出错** | **遵循 `specs/md_output_spec.md` 规范** |

## Recommended processing order for modern algebra

For group theory:

```text
sets and maps -> binary operations -> groups -> subgroups -> cyclic groups -> cosets -> Lagrange theorem -> normal subgroups -> quotient groups -> homomorphisms -> kernels/images -> first isomorphism theorem
```

For ring theory:

```text
rings -> subrings -> ideals -> quotient rings -> ring homomorphisms -> polynomial rings -> fields -> maximal ideals -> field extensions
```

## When to stop and ask for teacher review

升级条件：

- OCR 风险高且公式是定理/证明的核心
- 修复 2 轮仍失败
- 生成习题条件含糊
- 证明依赖未声明的约定
- 源笔记与标准代数约定冲突

## File map

- `tasks/` — 8 个分步 playbook（含 00_merge_structure、00_quickstart）
- `prompts/` — 11 个 agent prompt（cleaner/segmenter/concept_extractor/graph_builder/lesson_writer/example_generator/exercise_generator/solution_generator/auditor/repairer/student_feedback）
- `schemas/` — 8 个 JSON Schema（section/concept_card/knowledge_graph/worked_example/exercise/solution/audit_report/learning_package）
- `specs/` — **Markdown 产出规范**（`md_output_spec.md`）：定义所有下游 .md 产物的格式、front matter、标题层级、数学公式语法等标准
- `examples/` — 最小可运行小节样例
- `scripts/` — 项目脚手架、JSON 校验、**Markdown 合规校验**（`validate_md.py`）、Markdown 汇总脚本
- `manifest.txt` — 机器可读文件清单

## 与外部 skill 的依赖关系

| 上游 | 接口 | 用途 |
|------|------|------|
| **markitdown-ocr** | `pages/*.md` `sections/*.md` `chapters/*.md` `fullbook/00-book-full.md` | 三层次 OCR 结构化输入 |
| **merge_book_structure.py** | `--chapter-map "10:1:半群,50:2:环和域"` | 当原书无标准 Chapter 头时手动指定章节边界 |

| 下游 | 接口 | 用途 |
|------|------|------|
| **assemble_package.py** | `10_final/*.md` | 把学习包做成章节/全书 Markdown 汇总，供学生本地阅读 |
