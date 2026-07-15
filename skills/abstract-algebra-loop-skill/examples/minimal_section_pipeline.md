# Minimal Section Pipeline Example

## Input

Use `examples/sample_input_section.md`.

## Run order

1. Cleaner: use `prompts/cleaner_prompt.md`.
2. Segmenter: use `prompts/segmenter_prompt.md` and validate with `schemas/section.schema.json`.
3. Concept extractor: use `prompts/concept_extractor_prompt.md` and validate with `schemas/concept_card.schema.json`.
4. Graph builder: use `prompts/graph_builder_prompt.md` and validate with `schemas/knowledge_graph.schema.json`.
5. Lesson writer: use `prompts/lesson_writer_prompt.md`.
6. Example generator: use `prompts/example_generator_prompt.md` and validate each JSONL line with `schemas/worked_example.schema.json`.
7. Exercise generator: use `prompts/exercise_generator_prompt.md` and validate each JSONL line with `schemas/exercise.schema.json`.
8. Solution generator: use `prompts/solution_generator_prompt.md` and validate each JSONL line with `schemas/solution.schema.json`.
9. Auditor: use `prompts/auditor_prompt.md` and validate with `schemas/audit_report.schema.json`.
10. Repairer: if failed, use `prompts/repairer_prompt.md` and re-audit.

## Expected accepted outputs

- one card for `group.definition`;
- one card for `abelian_group.definition` if the note section includes the abelian statement;
- one worked example proving `(Z,+)` is a group;
- one non-example diagnosing why `(N,+)` is not a group;
- exercises across levels A-E;
- solutions with rubrics and error tags.
