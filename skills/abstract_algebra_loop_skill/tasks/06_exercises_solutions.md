# 06 - Exercises, Solutions, Rubrics

## Purpose

Generate graded practice from concept cards and worked examples.

## Exercise levels

- `A`: concept recognition.
- `B`: basic computation or direct verification.
- `C`: proof training.
- `D`: counterexample or boundary case construction.
- `E`: synthesis or transfer.

## Recommended distribution per concept

```text
A: 3 questions
B: 3 questions
C: 2 questions
D: 1 question
E: 1 question
```

## Exercise schema

Use `schemas/exercise.schema.json`.

## Solution schema

Use `schemas/solution.schema.json`.

## Error tags

Allowed tags:

- `definition_missing`
- `notation_confusion`
- `closure_error`
- `inverse_error`
- `normality_confusion`
- `proof_gap`
- `theorem_misuse`
- `computation_error`
- `overgeneralization`
- `well_definedness_error`
- `prerequisite_gap`

## Quality checks

- Problem conditions are sufficient.
- Proof problems are not ambiguous.
- Solution includes a logical chain.
- Rubric points sum to the total score.
- Common errors map to error tags.
