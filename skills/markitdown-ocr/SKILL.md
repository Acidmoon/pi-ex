---
name: markitdown-ocr
description: Convert documents, scanned PDFs, and images to Markdown via the local MarkItDown at E:\MarkitDown. Supports OCR (mmx/OpenAI-compatible), cross-page consistency normalization, Chinese translation, KaTeX repair, and structural book merge (pages→sections→chapters→fullbook) with progress-aware resume. Trigger when: OCR/extract PDF/image to Markdown, translate OCR pages, fix broken formulas, merge per-page OCR into a structured book, normalize cross-page artifacts (tables/lists/math), or resume an interrupted OCR pipeline.
---

# MarkItDown OCR & Book Merge

Use the local tool workspace at `E:\MarkitDown` unless the user explicitly asks for a different installation.

Key files:
- `E:\MarkitDown\.venv-markitdown\Scripts\python.exe`
- `E:\MarkitDown\.venv-markitdown\Scripts\markitdown.exe`
- `E:\MarkitDown\markitdown_ocr_convert.py`
- `E:\MarkitDown\mimo_pdf_vision_ocr.py`
- `E:\MarkitDown\assemble_ocr_pages.py`
- `E:\MarkitDown\translate_pages_mmx.py`
- `E:\MarkitDown\normalize_math_translation_terms.py`
- `E:\MarkitDown\fix_markdown_math_structure.py`
- `E:\MarkitDown\validate_katex_math.js`
- `E:\MarkitDown\markitdown.env`
- `C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py` — 四级合并管线
- `C:\Users\17740\.claude\skills\markitdown-ocr\scripts\normalize_pages.py` — 跨页一致性归一化
- `C:\Users\17740\.claude\skills\markitdown-ocr\test-prompts.json` — 5 个测试场景
- `C:\Users\17740\.claude\skills\markitdown-ocr\agents\openai.yaml`

## Route First

Use this routing before writing commands. State the chosen path and the reason in one sentence.

| User intent / input | Primary path | Output |
|---|---|---|
| Text-native PDF, Office, HTML, CSV, JSON, XML, ZIP, EPUB, URL | Normal MarkItDown CLI | One Markdown file |
| Scanned PDF, screenshot, image-only file, image-heavy Office file | `markitdown_ocr_convert.py` | One Markdown file |
| Long scanned book or math-heavy PDF where per-page resume matters | `mimo_pdf_vision_ocr.py` -> `assemble_ocr_pages.py` | `pages\page_####.md`, `usage.jsonl`, ordered Markdown |
| Existing per-page OCR needs Chinese translation | `translate_pages_mmx.py` -> `assemble_ocr_pages.py` | Translated page directory and ordered Markdown |
| Translation has residual English or formula structure issues | Repair scripts in order: residual repair → term normalization → math structure fix → KaTeX validation | Publishable Markdown |
| **OCR/translation/repaired pages need structural merge** | **`merge_book_structure.py`** | **`sections/`, `chapters/`, `fullbook/`** |
| **Cross-page consistency fix before merge** | **`normalize_pages.py` or `merge_book_structure.py --normalize`** | **Normalized page files** |
| **Re-run merge on existing output (skip done stages)** | **`merge_book_structure.py --resume`** | **Only missing/partial stages** |
| **Check what stages are already done** | **`merge_book_structure.py --status`** | **Per-stage status report** |
| **MIMO OCR → translation → repair → merge (full pipeline)** | **`mimo_pdf_vision_ocr.py` → assemble → translate → repair → `merge_book_structure.py --normalize`** | **`fullbook/00-book-full.md` + intermediate layers** |
| Local tools are missing or broken | Install/repair section | Working `E:\MarkitDown` workspace |

## Core Workflow

1. Verify the local installation before conversion or repair:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe -m markitdown --version
E:\MarkitDown\.venv-markitdown\Scripts\markitdown.exe --list-plugins
```

Expect `markitdown 0.1.6` or later and an `ocr` plugin from `markitdown_ocr`. If `markitdown.exe` fails after moving folders, use `python.exe -m markitdown` or rebuild the launcher with:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe -m pip install --force-reinstall --no-deps markitdown
```

2. Classify the document before choosing a command:

- Use normal MarkItDown CLI for text-native PDFs, DOCX, PPTX, XLSX, HTML, CSV, JSON, XML, ZIP, EPUB, and URLs when OCR is unnecessary.
- Use `markitdown_ocr_convert.py` for scanned PDFs, screenshots, image-only documents, or PDFs/DOCX/PPTX/XLSX with important embedded images.
- Use `mimo_pdf_vision_ocr.py` for long scanned books, math-heavy PDFs, or jobs that need page-level resume, cost tracking, and strict header/footer suppression.
- Use Azure Document Intelligence or Content Understanding only when the user specifically wants those services or has Azure endpoints ready.
- Use `merge_book_structure.py` after OCR/assembly/translation/repair when the user wants a book structured by its own table of contents into sections, chapters, and a single full-book document.
- Use `merge_book_structure.py` with `--chapter-pattern` when the default chapter detection regex does not match the book's layout.

3. Run a small sample first for paid or large OCR:

- For more than 50 pages with a paid vision model, OCR 3-5 representative pages first: first content page, dense formula page, table/figure page, and a late chapter page.
- Inspect sample output for running headers/footers, page numbers, broken formulas, missed figures, hallucinated blank pages, and token usage.
- Tighten the prompt or lower concurrency before continuing if any sample page fails these checks.

4. Resume incrementally: keep a persistent `--output-dir`; only rerun failed page ranges. Use `--strict` on assembly when the expected page range is known.

5. Normalize + merge as final step: run `merge_book_structure.py --normalize` to fix cross-page artifacts (tables, lists, spacing) and auto-detect chapter/section hierarchy in one pass. Three output levels: `sections/`, `chapters/`, `fullbook/`. Use `--resume` to skip completed stages on re-run; `--status` to inspect pipeline state.

6. Report final outputs:

- Give the exact output path(s), page range, page count, skipped/resumed pages, validation result, and any remaining risk.
- For structured output, also report the number of detected chapters and sections.
- Redact API keys and auth tokens. Summarize auth state instead of copying secrets.

🔴 CHECKPOINT · 🛑 STOP before costly or destructive actions:

- User confirmation is required before OCRing more than 50 paid pages, raising concurrency above `--workers 6`, using `--overwrite`, deleting intermediate outputs, or switching providers.
- If the user is unavailable and the action could spend money or overwrite reusable page outputs, stop and ask instead of guessing.
- If only a few pages failed, rerun only those pages without `--overwrite`.

Failure-mode routing:

| Trigger condition | First action | If still failing |
|---|---|---|
| `markitdown.exe` launcher fails | Use `python.exe -m markitdown` for the current run | Reinstall `markitdown` in the venv with `--force-reinstall --no-deps` |
| `ocr` plugin missing from `--list-plugins` | Install or repair `markitdown-ocr` in `.venv-markitdown` | Use the install/repair section and rerun verification |
| Running headers/footers appear in OCR text | Update the vision prompt with the strict body-area prompt below and rerun affected pages | Crop/render pages with smaller margins or post-filter repeated header/footer lines before assembly |
| Model says image input is unsupported | Switch to a known vision-capable model/profile | Use `mimo-v2.5` or another tested OpenAI-compatible vision model |
| Rate limit or timeout during concurrent OCR | Reduce `--workers`, keep the same output directory, and resume without `--overwrite` | Retry only failed page ranges with lower concurrency and shorter ranges |
| Some page files are missing at assembly | Rerun only missing `page_####.md` ranges | Assemble without `--strict` only when the user accepts incomplete output |
| Mixed English remains after translation | Run `translate_pages_mmx.py --mode repair --only-residual` | Run `normalize_math_translation_terms.py`, then assemble again |
| KaTeX/Markdown formula errors appear | Run `fix_markdown_math_structure.py`, assemble, then run `validate_katex_math.js` | Repair the listed page files only, then rerun the KaTeX validator |
| Blank page becomes model boilerplate | Restore from original OCR page or empty string | Add the empty-page rule to the translation/repair prompt |
| Chapter detection misses real chapters | Inspect page headers: are they `# Chapter N` or bare `Chapter N`? Pass `--chapter-pattern` override | Manually define chapter breaks in the script or run the merge with debug output |
| Cross-page artifacts (tables split, lists restart, blank lines) | Run `normalize_pages.py` or `merge_book_structure.py --normalize` | Review `--dry-run` output to confirm what changed |
| `--resume` skipped a stage that should be redone | A previous partial run left output files that look "complete" | Use `--force` to regenerate all stages, or delete the partial stage directory |
| `--status` shows unexpected "done" state | A stage directory has enough files but they're stale | Use `--force` to regenerate from scratch |
| Merge appears to hang on large book | Stage 2 (structure detection) reads all pages and must finish before write stages | Add `--status` to check progress; use `--resume` for incremental runs |
| Section splitting produces too many/few sections | Check whether section headers use `#`, `##`, or `**bold**` format; the script handles all three | If subsections (N.M.K) are being split as sections, the regex `(?![\.\d])` prevents this — verify the pattern still holds |
| Merge pipeline reports wrong page count | Count `<!-- page:NNNN-->` markers in the output to verify. Should match the number of non-empty input page files | Rerun assembly with `--strict` to confirm all pages exist |

Definition of done:

- Conversion-only job: output Markdown exists, is non-empty, and obvious images/tables/formulas were either captured or explicitly reported as limitations.
- Page-image OCR job: requested page range is present, `assemble_ocr_pages.py --strict` passes, and `usage.jsonl` exists for paid model runs.
- Translation job: translated page count matches the source page count, residual natural-language English has been checked, and known blank pages do not contain model boilerplate.
- Math-heavy final document: `validate_katex_math.js` reports zero errors, or every remaining error is listed with page/file references.
- **Structured-merge job**: output `fullbook/00-book-full.md` exists, chapter count matches the source book's table of contents, and section splits are sensible (no empty sections, no duplicate headers).

## Red Flag Actions（红灯行为清单）

以下操作可能导致数据丢失、金钱浪费或不可逆结果。执行前必须三思：

| 红灯动作 | 风险 | 正确做法 |
|---------|------|---------|
| 对 >50 页付费 OCR 不先跑样本 | 浪费配额，质量不可控 | 先跑 3-5 页样本检查再全量 |
| `--overwrite` 清不确定的输出 | 丢掉可能可复用的页面文件 | 先 inspect 已有输出，只重跑失败页 |
| 将页眉/页脚/页码视为正文 | 污染合并后的章节结构 | 在 OCR prompt 中显式禁止；`clean_page()` 会自动过滤 |
| 把顶部重复的 `第 X 章` / `Chapter X` 当作真实标题 | 产生虚假章节断点 | 仅当该行位于正文版心内才保留 |
| 全量重跑只失败了几页的 OCR | 浪费时间+金钱 | 只 rerun 失败页范围 |
| 在最终文档中打印 API Key | 安全泄露 | 用 env 文件管理，report 中只写 auth 状态摘要 |
| 翻译 LaTeX 变量/命令名/引用键/代码块 | 破坏公式和代码 | 只翻译自然语言文本 |
| 在页数/残留英文/KaTeX 未通过时宣布完成 | 交付低质量文档 | 逐个检查三项全部通过才 final |
| 在合并过程中修改 `pages/` 目录 | 破坏原始数据，无法恢复 | merge 是只读操作 |
| 跳过结构合并当用户明确要求"按章节整理" | 交付 flat 文档 | 始终运行 `merge_book_structure.py` |
| 产物散落桌面/下载/文档目录 | 文件污染，找不到输出 | 所有输出放到 `E:\MarkitDown\outputs\<项目名>\` 下 |
| normalize 不指定输出目录 | 意外覆盖源 pages | 每次用 `--output-dir <新目录>` 或 `--in-place`（谨慎） |
| 合并后残留 `.normalized_pages` 缓存 | 占用磁盘空间 | 用 `--clean` 自动清理 |

## Normal Conversion

Run:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\markitdown.exe "E:\path\input.pdf" -o "E:\path\output.md"
```

If the executable launcher is broken, run:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe -m markitdown "E:\path\input.pdf" -o "E:\path\output.md"
```

## OCR Conversion

Run from `E:\MarkitDown`:

```powershell
cd E:\MarkitDown
.\.venv-markitdown\Scripts\python.exe .\markitdown_ocr_convert.py "E:\path\scan.pdf" -o "E:\path\scan.md"
```

The wrapper enables `markitdown-ocr`, reads `markitdown.env`, and supports two OCR providers:

- `mmx`: uses the installed `mmx vision describe` CLI.
- `openai`: uses an OpenAI-compatible multimodal API via `OPENAI_API_BASE`, `OPENAI_API_KEY`, and `MARKITDOWN_LLM_MODEL`.
- named OpenAI-compatible profiles: use `--provider-profile <name>` to read `<NAME>_API_BASE`, `<NAME>_API_KEY`, and `<NAME>_LLM_MODEL`.

Override the provider for one run:

```powershell
.\.venv-markitdown\Scripts\python.exe .\markitdown_ocr_convert.py "E:\path\scan.pdf" -o "E:\path\scan.md" --ocr-provider mmx
```

Use the configured MIMO token-plan profile:

```powershell
.\.venv-markitdown\Scripts\python.exe .\markitdown_ocr_convert.py "E:\path\scan.pdf" -o "E:\path\scan.md" --ocr-provider openai --provider-profile mimo
```

For full-book page-image OCR with MIMO, use `E:\MarkitDown\mimo_pdf_vision_ocr.py` instead of `markitdown_ocr_convert.py`. It renders each PDF page, sends the page image to the MIMO OpenAI-compatible vision model, writes one Markdown file per page, and appends usage records to `usage.jsonl`.

Because pages are OCRed independently and later assembled, the vision prompt must explicitly suppress running headers and footers and must stay in per-page Markdown OCR mode. When creating or updating the OCR prompt for `mimo_pdf_vision_ocr.py` or `markitdown_ocr_convert.py`, use this strict math-note prompt:

```text
你是严谨的手写数学笔记 OCR 转写助手。请只转写本页"正文版心"内的真实内容，并输出 Markdown。

核心目标：
1. 转写当前页内容，不生成完整 LaTeX 文档；不要输出 \documentclass、导言区、\begin{document}、代码块外壳或解释性前后缀。
2. 保留正文阅读顺序、标题层级、段落、列表、例题、定理、定义、证明、习题、脚注、图题、表题和正文中的真实编号。
3. 数学内容必须精确：区分行内公式 `$...$` 和独立公式 `$$...$$`；准确转写上下标、分式、根号、求和、积分、极限、矩阵、向量、希腊字母、`\mathbb`、`\mathcal`、`\mathbf` 等。
4. 对多行推导、分段讨论、方程组、矩阵和对齐公式，优先保持原有换行与对齐关系；不要把普通中文句子放进数学模式。
5. 表格转成 Markdown 表格；尽量保留行列结构、表头、对齐、合并单元格含义和标题。复杂表格无法完全复原时，用紧凑 Markdown 加 `[表格结构不确定]` 标注。
6. 图形、图表、流程图、几何图和坐标图不要编造内容。转写可见文字、坐标轴、标签、图题，并用 Markdown 简要描述拓扑结构、相对位置、箭头方向、线型和几何关系。若图形适合 TikZ 且结构清晰，可附一个 fenced `tikz` 近似草图；不清楚处写 `% TODO: 人工复核...`。
7. 保留有意义的视觉标记：高亮写作 `[高亮: 内容]`，方框写作 `[方框: 内容]`，圈选写作 `[圈选: 内容]`，删除线写作 `~~内容~~`，特殊下划线/波浪线用 `[下划线: 内容]` 或 `[波浪线: 内容]`。只记录真实存在且影响理解的标记。
8. 默认丢弃页眉、页脚、页码、书名跑题、章节跑题、装饰线、水印、扫描工具栏和边缘噪声。顶部/底部反复出现的"第 X 章""Chapter X""书名""作者名""· 页码 ·"一律视为页眉页脚，除非它明显位于正文版心内并构成真实章节开头。
9. 对难以辨认的字符、符号或关系，用 `[?]` 或 `[疑似: ...]` 标记；不要凭空补写。对于不确定的图形坐标、曲线、颜色或线型，用 `[不确定: ...]` 简短标注。
10. 若本页完全空白，或除页眉页脚/水印/页码外没有正文，输出空字符串。
```

Recommended concurrency strategy:

- Start with `--workers 4`; this has been tested successfully and gives a clear speedup without obvious rate-limit failures.
- Increase to `--workers 6` only after a short 4-worker segment succeeds.
- Avoid very high concurrency unless the provider's rate limits are known.
- Always use a persistent `--output-dir`; existing `pages/page_####.md` files are skipped unless `--overwrite` is set, so interrupted runs can resume.
- Keep `--dpi 120 --jpeg-quality 70` for cost-controlled book OCR unless quality is visibly insufficient.
- Use `usage.jsonl` to compute token cost and report a per-page estimate after the sample run.

Full-book command template:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\mimo_pdf_vision_ocr.py "E:\path\book.pdf" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --profile mimo --start-page 1 --end-page 420 --dpi 120 --jpeg-quality 70 --max-tokens 4096 --timeout 300 --retries 1 --workers 4
```

## Assemble Page OCR Output

After page-image OCR, assemble the per-page Markdown files into one ordered document with `E:\MarkitDown\assemble_ocr_pages.py`.

Use explicit inputs and output paths:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\assemble_ocr_pages.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" -o "E:\MarkitDown\outputs\book.mimo-v25-vision\book.ordered.md" --start-page 1 --end-page 420 --strict
```

Assembly behavior:

- Sort files by the numeric page number in `page_####.md`.
- Remove the leading `<!-- page: N -->` marker from each page before re-inserting a clean page marker.
- Fail early with `--strict` if any requested page is missing.
- Use `--page-heading` only when visible `## Page N` headings are desired in the final Markdown.

## Translate Page OCR Output

Use `E:\MarkitDown\translate_pages_mmx.py` to translate each per-page Markdown file with `mmx text chat`, preserving page structure and writing translated pages to a sibling `trans` directory.

Default strategy:

- Use `--model minimax-m3` for text translation.
- Use `--workers 10` for high throughput, but expect possible Token Plan rate limits.
- If pages fail with rate-limit errors, rerun only missing pages with lower concurrency such as `--workers 2`.
- Existing translated files are skipped unless `--overwrite` is set.
- The prompt instructs the model to translate only English into Chinese while preserving Chinese, Markdown, tables, LaTeX formulas, variables, numbering, and references.

Full run:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\translate_pages_mmx.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --out-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans" --model minimax-m3 --workers 10 --max-tokens 4096 --temperature 0 --retries 2
```

Retry specific missing pages:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\translate_pages_mmx.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --out-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans" --model minimax-m3 --workers 2 --pages "296,297,298"
```

After translation, assemble the translated `trans\page_####.md` files with `assemble_ocr_pages.py`:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\assemble_ocr_pages.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans" -o "E:\MarkitDown\outputs\book.mimo-v25-vision\book.translated.ordered.md" --start-page 1 --end-page 420 --strict
```

### Repair Mixed Chinese-English Translation

If the translated pages still contain natural-language English, do not immediately rerun the full translation from OCR. Use the repair workflow:

1. Run `translate_pages_mmx.py` in repair mode against the translated page directory. Use `--only-residual` to copy clean pages and call `mmx` only for pages with detected residual English.

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\translate_pages_mmx.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans" --out-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-repair" --model minimax-m3 --workers 6 --max-tokens 4096 --temperature 0 --retries 2 --mode repair --only-residual --residual-threshold 1 --overwrite
```

2. Normalize common untranslated mathematical terms and bilingual parentheses with `normalize_math_translation_terms.py`. This outputs a new ordered page directory, restores truly blank OCR pages if the model returned an empty-content notice, skips reference pages, and avoids changing code/formula-heavy text.

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\normalize_math_translation_terms.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-repair" --out-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-normalized" --original-pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --overwrite
```

3. Assemble the repaired pages:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\assemble_ocr_pages.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-normalized" -o "E:\MarkitDown\outputs\book.mimo-v25-vision\book.zh.ordered.md" --start-page 1 --end-page 420 --title "书名（中文翻译修订版）" --strict
```

Quality checks for repaired translations:

- Translated pages assembled with no missing pages for the requested range.
- No `你的内容是空的` model error text remains in the assembled document.
- Residual natural-language English candidates outside formulas/code/references are reduced to zero or listed as accepted exceptions.

### Fix Markdown/KaTeX Structure

After OCR and translation, run a Markdown math structure pass before treating the book as final. This fixes common model/OCR output that breaks KaTeX:

- `b. $$` or `(1) $$` where display math starts on the same line as text.
- Single-line display formulas like `$$ ... $$`.
- Formula numbers emitted after the closing delimiter, such as `$$ (3.3.6)`, by converting them to `\tag{3.3.6}`.
- Localized OCR truncations or malformed display-math blocks found during validation.

Run:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\fix_markdown_math_structure.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-normalized" --out-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-mathfixed" --overwrite
```

Assemble:

```powershell
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\assemble_ocr_pages.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans-mathfixed" -o "E:\MarkitDown\outputs\book.mimo-v25-vision\book.zh.mathfixed.md" --start-page 1 --end-page 420 --title "书名（中文翻译修订版，公式结构修复）" --strict
```

Validate with KaTeX after installing the local checker dependency once:

```powershell
npm install katex --prefix E:\MarkitDown
node E:\MarkitDown\validate_katex_math.js "E:\MarkitDown\outputs\book.mimo-v25-vision\book.zh.mathfixed.md"
```

Expected result format:

```json
{"formulas":1234,"errors":0}
```

The `formulas` count varies by document; `errors` must be `0` before calling the math-heavy file final.

## Structural Book Merge

After OCR/assembly (and optionally translation + repair), run the merge pipeline to auto-detect the book's chapter and section hierarchy from the page content itself. This turns a flat list of page files into three structured output levels.

### How it works

The merge pipeline auto-discovers the book's structure from the page content itself:

1. Scan pages in order, cleaning headers/footers
2. Detect chapter starts via `Chapter N` + "本章内容/学习目标" markers
3. Split chapters into sections by `#/##/###/**bold** N.M` headings (N.M.K subsections excluded)
4. Output three levels: `sections/` → `chapters/` → `fullbook/`

**🔴 CHECKPOINT**: Before running merge on a large book (>200 pages), verify chapter detection by running `--status` first. If chapter count doesn't match the TOC, inspect OCR quality of chapter-start pages before proceeding.

## Output Convention（输出产物规范）

所有输出必须遵守以下路径规范，不得在用户工作目录、桌面、下载等位置遗留文件：

| 产物 | 规范路径 | 说明 |
|------|---------|------|
| OCR 页文件 | `<project>/pages/page_####.md` | 由 mimo_pdf_vision_ocr.py 的 `--output-dir` 指定 |
| 归一化页文件 | `<project>/.normalized_pages/` | 由 `--normalize` 自动管理，`--clean` 可清理 |
| 小节文件 | `<project>/sections/*.md` | merge_book_structure.py 的 `--output-dir` 下 |
| 章节文件 | `<project>/chapters/*.md` | 同上 |
| 全书文件 | `<project>/fullbook/00-book-full.md` | 同上 |
| 翻译页文件 | `<project>/pages/trans/page_####.md` | translate_pages_mmx.py 的 `--out-dir` |
| 修理中间产物 | `<project>/pages/trans-*/` | 用完即清理，不留废弃目录 |
| 临时缓存 | `<project>/.normalized_pages/` | `merge_book_structure.py --clean` 自动删除 |

**铁律：**
- 所有输出必须通过 `--output-dir` 显式指定目录，禁止默认写入源目录
- `normalize_pages.py` 默认**不写任何文件**，必须同时给出 `--output-dir <dir>` 或 `--in-place`
- `merge_book_structure.py --clean` 在合并完成后清理 `.normalized_pages` 缓存
- 不要在 `C:\Users\<用户名>\Documents\`、`桌面`、`Downloads` 等位置创建项目文件
- 项目文件统一放在 `E:\MarkitDown\outputs\<项目名>\` 下

### Run

Basic merge — output goes to `<project>/sections/`, `<project>/chapters/`, `<project>/fullbook/`:
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision"
```

With normalization (fix cross-page artifacts, then merge):
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --normalize --clean
```

Resume mode (skip completed stages):
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --resume
```

Check pipeline status:
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --status
```

Force overwrite all outputs:
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --force
```

Pipeline stage detection (used by --resume and --status):
- `sections/` = done when it has 3+ non-empty `.md` files
- `chapters/` = done when it has 3+ non-empty `.md` files
- `fullbook/` = done when `00-book-full.md` exists and is non-empty

### Output structure

```
<output-dir>/
  sections/          section-level merged files
    ├── 00-01-front-matter.md
    ├── 01-01-1.1 Mathematics English.md
    ├── 01-02-1.2 Review of calculus.md
    ├── 02-01-2.1 Gauss elimination.md
    ├── 02-02-2.2 Pivoting strategies.md
    └── ...
  chapters/          chapter-level merged files
    ├── 00-front-matter.md
    ├── 01-1. Mathematical Preliminaries.md
    ├── 02-2. Direct Methods for Solving Linear Systems.md
    └── ...
  fullbook/           one merged document for the entire book
    └── 00-book-full.md
```

### Naming convention

- **Section files**: `{chapter:02d}-{section:02d}-{title_slug}.md`
- **Chapter files**: `{chapter:02d}-{title_slug}.md`
- **Full book**: `00-book-full.md`

### Full pipeline example (OCR → assemble → translate → repair → normalize → merge)

```powershell
# 1. OCR
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\mimo_pdf_vision_ocr.py "E:\path\book.pdf" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --profile mimo --start-page 1 --end-page 420 --dpi 120 --jpeg-quality 70 --max-tokens 4096 --workers 4

# 2. Assemble
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\assemble_ocr_pages.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" -o "E:\MarkitDown\outputs\book.mimo-v25-vision\book.ordered.md" --start-page 1 --end-page 420

# 3. Translate (optional)
E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\translate_pages_mmx.py --pages-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --out-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\pages\trans" --model minimax-m3 --workers 10

# 4. Normalize + structural merge, clean up cache
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision" --normalize --clean

# Final output tree:
#   E:\MarkitDown\outputs\book.mimo-v25-vision/
#     sections/   91 files  (each section as a single document)
#     chapters/   10 files  (each chapter as a single document)
#     fullbook/    1 file   (complete book)
#     pages/     410 files  (original OCR, untouched)
```

### When to use which page source for merge

| Page source | Merge use case |
|---|---|
| `pages/` (original OCR) | Create structured book from English OCR output |
| `pages/trans/` (translated) | Create structured book from Chinese translation |
| `pages/trans-repair/` (repaired) | Create structured book from repaired translation |
| `pages/trans-mathfixed/` (math-fixed) | Create structured book from final math-fixed output |

### Cross-Page Normalization

Before structural merge, run `normalize_pages.py` to fix inconsistencies introduced by per-page OCR. Best used as `--normalize` flag on the merge script.

What it fixes:

| Artifact | How it's fixed |
|---|---|
| Tables split across pages | Detects `|...|` rows separated by `<!-- page:NNNN-->` markers and stitches them |
| Numbered lists restarting at 1 each page | Renumbers list items across page boundaries (heuristic) |
| 3+ consecutive blank lines | Collapsed to 2 (one visual blank line) |
| Display math `$$...$$` spacing | Ensures blank line before `$$` and after `$$` |
| Headings without preceding blank line | Inserts blank line before `#`/`##`/`###` headings |
| Inconsistent `<!-- page: N -->` format | Normalized to `<!-- page:NNNN-->` |

Run standalone (output to new directory — recommended):
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\normalize_pages.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --output-dir "E:\MarkitDown\outputs\book.mimo-v25-vision\.normalized_pages"
```

⚠️ **重要**: 必须指定 `--output-dir <dir>` 或 `--in-place`，默认不会写任何文件（防误伤源目录）。
- `--output-dir`：输出到新目录（推荐，不破坏源数据）
- `--in-place`：直接覆盖源文件（破坏性，谨慎使用）

Dry-run (preview changes without writing):
```powershell
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\normalize_pages.py" "E:\MarkitDown\outputs\book.mimo-v25-vision\pages" --dry-run
```

### Progress Detection and Resume

The merge pipeline tracks which output stages are complete and can skip them on subsequent runs:

| Flag | Behavior |
|---|---|
| *(no flag)* | Fresh run: overwrites all output stages |
| `--resume` | Checks each stage; skips if already done |
| `--force` | Overwrite all output even if already exists |
| `--status` | Print pipeline state and exit (no write) |

Stage detection rules:
- `sections/`: done if has 3+ non-empty `.md` files
- `chapters/`: done if has 3+ non-empty `.md` files
- `fullbook/`: done if `00-book-full.md` exists and is non-empty

Typical resume scenario:
```powershell
# First run: normalize + merge everything
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" pages --output-dir . --normalize

# Second run (e.g., after fixing some pages): only regenerate changed output
python "C:\Users\17740\.claude\skills\markitdown-ocr\scripts\merge_book_structure.py" pages --output-dir . --resume --normalize
```

### Section detection failures and fixes

| Symptom | Likely cause | Fix |
|---|---|---|
| Too many sections | Subsections (N.M.K) being split as separate sections | Verify `(?![\.\d])` in the regex is working; the pattern should reject `3.10.1` after matching `3.10` |
| Duplicate sections (e.g., "5.1" appears twice) | "本章内容" bullet list matched alongside the real `# 5.1` header | The script deduplicates by section number; if duplicates remain, check if both the list item and the real header have `#`/`##` prefix |
| No sections detected for a chapter | Section headers are plain text without `#` or `**` prefix | Add the section heading format to the patterns in `find_section_headers()` |
| Wrong chapter count | A chapter-opening page lacks both "本章内容" and "学习目标" | Check the chapter start page OCR quality; `--chapter-pattern` override can help |

## Configure mmx OCR

Prefer `mmx` when the user asks to use their local MiniMax/mmx setup. Confirm auth:

```powershell
mmx auth status --quiet
```

Set `E:\MarkitDown\markitdown.env`:

```env
MARKITDOWN_OCR_PROVIDER=mmx
MMX_CLI=
MMX_API_KEY=
MMX_REGION=
```

Leave `MMX_API_KEY` empty when `mmx auth status` already shows a configured API key. Set `MMX_REGION=cn` or `global` only when needed. Current `mmx vision describe` may not expose a model selector; use the CLI's default vision model unless the installed CLI supports a model flag.

## Configure OpenAI-Compatible OCR

Use this when the user provides a multimodal model `base_url`, API key, and model name.

Set `E:\MarkitDown\markitdown.env`:

```env
MARKITDOWN_OCR_PROVIDER=openai
OPENAI_API_BASE=https://provider.example/v1
OPENAI_API_KEY=sk-...
MARKITDOWN_LLM_MODEL=model-name
```

If the provider gives a full `/chat/completions` URL, trim it to the API root, usually ending in `/v1`.

For additional providers, prefer named profile variables instead of overwriting the default OpenAI-compatible slot:

```env
MIMO_API_BASE=https://api.xiaomimimo.com/v1
MIMO_API_KEY=...
MIMO_LLM_MODEL=mimo-v2.5-pro
```

## Install Or Repair

If `E:\MarkitDown` is missing, create the local workspace:

```powershell
New-Item -ItemType Directory -Path E:\MarkitDown -Force | Out-Null
cd E:\MarkitDown
python -m venv .venv-markitdown
.\.venv-markitdown\Scripts\python.exe -m pip install -U pip
.\.venv-markitdown\Scripts\python.exe -m pip install "markitdown[all]" markitdown-ocr openai
```

Create `markitdown.env` with either the mmx or OpenAI-compatible configuration above. If the wrapper script is missing, recreate or inspect `E:\MarkitDown\markitdown_ocr_convert.py` from prior local setup before using OCR.

If the install command fails:

| Trigger condition | Action |
|---|---|
| `python` is not found | Use the installed Python launcher or the user's known Python path, then rerun venv creation |
| `pip install "markitdown[all]"` fails on optional media dependencies | Install `markitdown` and `markitdown-ocr` first, then add optional dependencies only for the requested file type |
| `markitdown_ocr_convert.py` is missing | Search `E:\MarkitDown` for prior copies; if none exist, stop and ask before recreating wrapper behavior from memory |
| `markitdown.env` exists | Preserve it and redact secrets before showing any snippet |

## Batch Conversion

Use normal conversion for clean text files:

```powershell
Get-ChildItem "E:\docs" -File -Recurse |
  Where-Object { $_.Extension -in ".pdf",".docx",".pptx",".xlsx",".html",".csv",".json" } |
  ForEach-Object {
    $out = Join-Path $_.DirectoryName ($_.BaseName + ".md")
    E:\MarkitDown\.venv-markitdown\Scripts\markitdown.exe $_.FullName -o $out
  }
```

Use OCR wrapper for scans or screenshot-heavy files:

```powershell
Get-ChildItem "E:\scans" -File -Recurse |
  Where-Object { $_.Extension -in ".pdf",".png",".jpg",".jpeg",".webp",".docx",".pptx",".xlsx" } |
  ForEach-Object {
    $out = Join-Path $_.DirectoryName ($_.BaseName + ".md")
    E:\MarkitDown\.venv-markitdown\Scripts\python.exe E:\MarkitDown\markitdown_ocr_convert.py $_.FullName -o $out
  }
```

## Troubleshooting

- `ffmpeg` warning: only affects audio/video conversion. Ignore for PDFs/images/Office OCR.
- OCR output is empty: verify `markitdown.env`, `mmx auth status`, or the OpenAI-compatible model supports image input.
- `markitdown.exe` fails after folder moves: use `python.exe -m markitdown` or force-reinstall `markitdown` in the venv.
- Large scanned PDFs may be slow or costly because each page/image can invoke a vision model.
- Do not print real API keys in final answers or logs. Prefer environment files and summarize redacted auth status.
- Missing pages after an interrupted run: rerun only the missing range against the same `--output-dir`, then assemble with `--strict`.
- Unexpected repeated headings in assembled output: fix the OCR prompt and rerun affected pages; do not post-hoc delete real chapter-opening titles.
- Merge pipeline detects wrong chapter count: open a few chapter-start pages and confirm the OCR captured both `Chapter N` and the 本章内容/学习目标 markers. If one is missing, `--chapter-pattern` override may help.
- Merge pipeline detects no sections: verify section headers use `# N.M`, `## N.M`, or `**N.M**` format. If they use a different pattern, update `find_section_headers()` in the script.
