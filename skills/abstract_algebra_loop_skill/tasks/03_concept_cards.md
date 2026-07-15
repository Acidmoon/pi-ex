# 03 - Concept Cards

## Purpose

Extract minimal teachable units from structured sections.

A concept card should represent one of:

- definition
- theorem
- method
- example pattern
- non-example pattern
- proof strategy
- notation
- common misconception

## Input

Structured section JSON plus cleaned source text.

## Output schema

Use `schemas/concept_card.schema.json`.

## Required card fields

- `id`
- `title`
- `type`
- `source`
- `statement`
- `prerequisites`
- `notations`
- `examples`
- `non_examples`
- `common_mistakes`
- `exercise_tags`
- `teacher_review_status`

## Concept ID convention

Use stable dot-separated IDs:

```text
group.definition
subgroup.one_step_test
normal_subgroup.definition
homomorphism.kernel
ring.ideal.definition
```

## Quality checks

- One card = one teachable idea.
- No card lacks a source.
- Definitions include all required conditions.
- Theorems include assumptions and conclusions.
- Common mistakes are mathematically meaningful.
