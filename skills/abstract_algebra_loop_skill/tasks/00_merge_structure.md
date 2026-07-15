# 00 - 结构整理（markitdown-ocr 三层次合并）

## Purpose

如果传入的是 markitdown-ocr 产出的原始 `pages/*.md`，先用 `merge_book_structure.py` 整理为 `sections/`、`chapters/`、`fullbook/` 三层次，再进入 Task 01。

如果传入的已经是 `sections/*.md`、`chapters/*.md` 或 `fullbook/00-book-full.md`，本步骤可跳过。

## Inputs

- `pages/page_NNNN.md` — 单页 OCR 文件（来自 `mimo_pdf_vision_ocr.py`）
- 或 `sections/*.md` `chapters/*.md` `fullbook/00-book-full.md` — 已是结构化输出

## Operations

### Step 0a — 识别输入粒度

```bash
# 自动识别
if test -d "$PROJECT/pages"; then
  INPUT_GRANULARITY="pages"
elif test -d "$PROJECT/sections"; then
  INPUT_GRANULARITY="sections"
elif test -d "$PROJECT/chapters"; then
  INPUT_GRANULARITY="chapters"
elif test -f "$PROJECT/fullbook/00-book-full.md"; then
  INPUT_GRANULARITY="fullbook"
fi
```

### Step 0b — 若为 pages/，调用合并脚本

```bash
python "C:/Users/17740/.claude/skills/markitdown-ocr/scripts/merge_book_structure.py" \
  "$PROJECT/pages" \
  --output-dir "$PROJECT" \
  --normalize
```

### Step 0c — 若原书无标准 Chapter 头（如 OCR 笔记用裸 `# 标题`）

使用 `--chapter-map` 手动指定章节边界，例如：

```bash
python ".../merge_book_structure.py" \
  "$PROJECT/pages" \
  --output-dir "$PROJECT" \
  --normalize \
  --chapter-map "10:1:半群,50:2:环和域"
```

章节边界候选来源：

1. 翻 pages 找出现 `# 主题` 但没有 `# 第N章 主题` 的页面（典型笔记格式）
2. 翻 pages 找 `## 第N章 主题` 等显性章节头
3. 用户口头指定

### Step 0d — 验证合并产物

```bash
python ".../merge_book_structure.py" "$PROJECT/pages" --output-dir "$PROJECT" --status
```

期望输出：

```text
[OK] sections/  [done]
[OK] chapters/  [done]
[OK] fullbook/  [done]
```

若仍有 `missing`，检查页码标记 `<!-- page:NNNN-->` 是否完整。

## 🔴 CHECKPOINT · CK-1：合并完成后停止

展示给用户：

- 章节数（chapters/）
- 小节数（sections/）
- 全文页数（fullbook/ 的 `<!-- page: -->` 计数）
- 是否有空小节或页码跳跃

**确认后**才进入 Task 01。

## Output

```text
<project>/
  pages/               # 保留（不可改）
  sections/*.md        # 推荐输入粒度
  chapters/*.md        # 章节粒度（可选输入）
  fullbook/00-book-full.md
```

## 推荐：粒度选择矩阵

| 输入粒度 | Token 规模 | 适合场景 | Task 01 处理策略 |
|----------|-----------|----------|------------------|
| `pages/*.md`（单页） | ~500 tokens/页 | 细粒度复习、术语卡片 | 需先合并到 sections/ |
| `sections/*.md`（小节） | ~3000-8000 tokens/节 | **推荐默认** | 1 节 = 1 学习包 |
| `chapters/*.md`（章节） | ~20000-50000 tokens/章 | 跨小节主题复习 | 拆为 N 个小节包，按顺序处理 |
| `fullbook/*.md` | ~150000 tokens | 仅做总览 | 禁止单次输入 |

## Quality checks

- sections/ 至少 3 个非空小节
- 每个小节含 `<!-- page:NNNN-->` 标记以便溯源
- 无空小节（占位文件）
- 章节编号无跳号

## 反例与黑名单

| 反模式 | 后果 |
|--------|------|
| 在 Task 00 跑之前就把 pages/*.md 拼成单文件输入 | 丢失小节标题，无法生成 learning path |
| 合并后删除原始 pages/ | 溯源链断裂，audit 无法定位 OCR 错误 |
| 用 `--overwrite` 强行覆盖已有合并产物 | 可能丢失手工调整的小节标题 |