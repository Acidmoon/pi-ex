# 08 - Student Feedback and Adaptive Regeneration

## Purpose

Use student responses and error logs to generate targeted review and variation exercises.

## Input

- Student answer.
- Exercise ID.
- Solution and rubric.
- Existing error log.

## Feedback loop

```text
student answer
  -> grade with rubric
  -> assign error tags
  -> map error tags to concept cards
  -> provide short feedback
  -> generate 1 worked example if needed
  -> generate 3 variation exercises
  -> schedule spaced review
```

## Feedback style

Feedback should be:

- specific;
- short;
- tied to the definition or theorem;
- focused on the next action.

## Error-to-action map

- `definition_missing`: ask student to restate definition and identify missing condition.
- `closure_error`: generate verification drills.
- `inverse_error`: generate inverse/identity examples.
- `normality_confusion`: compare subgroup vs normal subgroup.
- `proof_gap`: ask for missing logical bridge.
- `theorem_misuse`: show theorem assumptions before reuse.
- `well_definedness_error`: generate quotient operation well-definedness examples.
