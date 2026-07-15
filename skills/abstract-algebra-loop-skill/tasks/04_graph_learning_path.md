# 04 - Knowledge Graph and Learning Path

## Purpose

Build prerequisite relations and use them to constrain examples, exercises, and review.

## Input

Accepted concept cards.

## Output schema

Use `schemas/knowledge_graph.schema.json`.

## Relation types

Allowed relation types:

- `prerequisite`
- `enables`
- `example_of`
- `non_example_of`
- `theorem_uses`
- `method_for`
- `common_confusion`
- `review_after`

## Learning path rules

1. A concept may only use prerequisites already in the graph or included in the same package.
2. If an explanation uses an advanced idea, mark it as `enrichment`.
3. Exercises must list prerequisite concepts explicitly.

## Recommended group theory path

```text
set -> map -> binary_operation -> group -> subgroup -> cyclic_group -> coset -> lagrange_theorem -> normal_subgroup -> quotient_group -> homomorphism -> kernel_image -> first_isomorphism_theorem
```

## Quality checks

- No cycles in prerequisite edges unless explicitly marked as conceptual cross-reference.
- All exercise prerequisites exist as graph nodes.
- High-level theorems do not appear before definitions.
