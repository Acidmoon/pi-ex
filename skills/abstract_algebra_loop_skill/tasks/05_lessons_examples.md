# 05 - Lesson Explanations and Worked Examples

## Purpose

Generate student-facing explanations and worked examples from concept cards.

## Explanation structure

Each explanation should contain:

1. What problem this concept solves.
2. Formal definition or theorem statement.
3. Plain-language interpretation.
4. One positive example.
5. One non-example or counterexample.
6. Common mistake.
7. Connection to previous and next concepts.

## Worked example structure

Use `schemas/worked_example.schema.json`.

Required fields:

- `id`
- `concept_id`
- `title`
- `question`
- `strategy`
- `steps`
- `key_reasoning`
- `common_errors`
- `variation`
- `source`

## Example types

Generate at least:

- standard positive example;
- non-example diagnosis;
- transfer example;
- proof-pattern example when applicable.

## Quality checks

- Every step cites a reason, definition, or theorem.
- The solution does not invoke unavailable prerequisites.
- The example teaches a reusable method, not just one isolated answer.
