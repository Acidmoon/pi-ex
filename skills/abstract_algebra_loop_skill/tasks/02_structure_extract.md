# 02 - Structure Extraction

## Purpose

Convert cleaned Markdown into machine-readable section and block metadata.

## Input

Cleaned Markdown from task 01.

## Output schema

Use `schemas/section.schema.json`.

## Block types

Allowed block types:

```text
definition
theorem
lemma
proposition
corollary
proof
example
remark
exercise
unknown
```

## Required fields

Each block must include:

- `id`
- `type`
- `title`
- `source.page_start`
- `source.page_end`
- `text`
- `ocr_risk`

## Quality checks

- Headings are not confused with theorem statements.
- Proofs are connected to their theorem when possible.
- Exercises are not treated as examples.
- Unknown blocks are preserved, not discarded.
