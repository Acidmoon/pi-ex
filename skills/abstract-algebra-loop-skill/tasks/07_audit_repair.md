# 07 - Audit and Repair Loop

## Purpose

Catch mathematical, pedagogical, traceability, and schema errors before publishing.

## Audit input

Audit each package containing:

- source text;
- concept cards;
- graph update;
- explanations;
- worked examples;
- exercises;
- solutions;
- rubrics.

## Audit dimensions

1. Mathematical correctness.
2. Faithfulness to source.
3. Completeness of assumptions.
4. OCR risk handling.
5. Prerequisite consistency.
6. Teaching clarity.
7. Schema validity.
8. Assessment usability.

## Audit output

Use `schemas/audit_report.schema.json`.

## Repair loop

```text
generate artifact
  -> audit artifact
  -> if passed, accept
  -> if failed, send artifact + audit report to repairer
  -> re-audit
  -> if failed after 2 repairs, mark needs_teacher_review
```

## Fatal errors

Treat these as fatal:

- wrong theorem statement;
- missing assumption that changes truth value;
- invalid proof step;
- ambiguous exercise with multiple unintended answers;
- exercise solution contradicts question;
- source attribution is missing for a concept.
