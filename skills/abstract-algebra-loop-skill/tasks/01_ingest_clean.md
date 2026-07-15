# 01 - 摄入与清洗 OCR Markdown

## Purpose

将 OCR Markdown 转为可信的源文档，同时保留页码与章节引用。

## Inputs

支持三种粒度输入（来自 markitdown-ocr 工作流）：

| 输入类型 | 路径 | 处理策略 |
|----------|------|----------|
| **单个小节**（推荐） | `sections/NN-NN-title.md` | 1 节 = 1 学习包，原样处理 |
| **整章** | `chapters/NN-title.md` | 按 `<!-- page:NNNN-->` 拆分，每 5 页为一段送 LLM，再合并 |
| **单页** | `pages/page_NNNN.md` | 仅做术语卡片或碎片复习，需明确标 `granularity=page` |
| **单文件**（兼容） | `notes_ocr.md` | 同单个小节处理 |

**默认**：`sections/*.md`。

## Input auto-detection

```python
def detect_granularity(path: str) -> str:
    if path.endswith(".md") and "/" not in path:
        return "file"           # notes_ocr.md
    if "/sections/" in path:
        return "section"
    if "/chapters/" in path:
        return "chapter"
    if "/pages/" in path and "page_" in path:
        return "page"
    if "/fullbook/" in path:
        return "fullbook"      # 禁用，禁止单次输入
    return "unknown"
```

`fullbook/` 单次输入被禁止，必须先 Task 00 拆分。

## Operations

1. **保留页码标记** `<!-- page: 12 -->`
2. **归一化标题层级**：保持 `#/##/###` 不变，不要升级或降级
3. **保留章节上下文**：在每个块 metadata 写入 `source.section`
4. **恢复高置信度 OCR 错误**：如明显的 `ker`、`im`、`G/H`、上下标
5. **标记不确定公式**：`[疑似OCR错误]` 或 `ocr_risk: high`
6. **识别块类型**：definition / theorem / proof / example / remark / exercise / unknown
7. **生成 OCR 风险清单**

## Page mapping 策略

| 输入粒度 | `source.page` 字段 | `source.section` 字段 |
|----------|---------------------|------------------------|
| sections | 从 `<!-- page:NNNN-->` 提取首尾 | 文件名（不含 .md） |
| chapters | 同上 | 文件名 |
| pages | 文件名 NNNN | "page_NNNN" |
| file | 从 `<!-- page:NNNN-->` 提取 | "unknown" |

## Output

```markdown
<!-- page: 12 -->
### 2.1 群的定义

[定义] (id: def.group.definition, source: {file: sections/01-02-1.1 半群.md, page_start: 12, page_end: 14})
...
[/定义]

[OCR风险]
- line: 13: $G = \{ (a,b) \mid a \in H, b \in K \}$  → 疑似 $H \times K$ 误识别
- reason: 原笔记手写体模糊，置信度 0.6
[/OCR风险]
```

## Quality checks

- [ ] 页码标记全部保留
- [ ] 无数学结论被静默添加
- [ ] 含糊公式标记 `[疑似OCR错误]` 或 `ocr_risk: high`
- [ ] 块视觉可读
- [ ] 每个块含 source.file、source.page、source.section

## 反例与黑名单

| 反模式 | 后果 |
|--------|------|
| 把 `<!-- page:NNNN-->` 替换成无页码纯文本 | 溯源链断裂，audit 无法定位 |
| 静默修正 `[疑似OCR错误]` 为看似正确公式 | 引入幻觉，违反 Non-negotiable #4 |
| 把整章 chapters/*.md 单次送 LLM | 违反 Non-negotiable #1（chunk small），token 超限 |
| 把多个 sections/*.md 拼成单次输入 | 跨小节混合，审计失败率高 |

## 与上游 markitdown 的衔接

- 输入来自 `merge_book_structure.py --normalize` 输出
- 每个 sections/*.md 文件已含正确的 `<!-- page:NNNN-->` 标记
- 章节上下文已写入文件名前缀（`NN-NN-title.md`）

## 下一步

进入 **Task 02 - Structure Extraction**。