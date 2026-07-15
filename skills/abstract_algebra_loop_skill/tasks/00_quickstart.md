# Quickstart

## Goal

Transform one OCR Markdown section into a complete, auditable learning package.

## Minimal pipeline

```text
Input: one section of OCR Markdown
Output:
- cleaned section
- concept cards
- knowledge graph update
- student explanation
- worked examples
- exercises
- solutions and rubrics
- audit report
```

## Step sequence

1. Normalize the OCR text with `prompts/cleaner_prompt.md`.
2. Segment the cleaned text with `prompts/segmenter_prompt.md`.
3. Extract concept cards with `prompts/concept_extractor_prompt.md`.
4. Build or update the knowledge graph with `prompts/graph_builder_prompt.md`.
5. Generate explanations and examples with `prompts/lesson_writer_prompt.md` and `prompts/example_generator_prompt.md`.
6. Generate exercises and solutions with `prompts/exercise_generator_prompt.md` and `prompts/solution_generator_prompt.md`.
7. Audit everything with `prompts/auditor_prompt.md`.
8. Repair failed artifacts with `prompts/repairer_prompt.md`.
9. Save accepted artifacts to the project folder.

## Recommended project scaffold

Run:

```bash
python scripts/scaffold_project.py /path/to/algebra_project
```

This creates:

```text
00_raw_ocr/
01_cleaned/
02_structured/
03_concepts/
04_graph/
05_lessons/
06_examples/
07_exercises/
08_review/
09_teacher_review/
```

## Acceptance threshold

- Audit score >= 85.
- No fatal mathematical errors.
- All source references present.
- All high-risk OCR regions flagged.
- Teacher review status included.
