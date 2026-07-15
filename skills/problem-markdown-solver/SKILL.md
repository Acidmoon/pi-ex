---
name: problem-markdown-solver
description: Analyze uploaded exercise and exam problems from TXT, Markdown, PDF, JPG, JPEG, or PNG files. Use when Codex needs to extract or transcribe the question, identify the knowledge points involved, write a complete step-by-step solution without skipping derivations, and generate a readable Markdown file with correctly rendered LaTeX math.
---

# Problem Markdown Solver

## Workflow
1. Determine the source format before solving.
   - Read `.txt` and `.md` files directly.
   - For `.pdf`, extract text when possible; if the PDF is scanned or formulas and diagrams are unclear, inspect the rendered pages visually before reconstructing the question.
   - For `.jpg`, `.jpeg`, and `.png`, inspect the image directly and transcribe the problem statement before solving.
2. Normalize the problem statement.
   - Rebuild a clean version of the question in Markdown.
   - Preserve symbols, indices, units, inequalities, and sub-questions.
   - Do not silently omit conditions, answer constraints, or diagram labels.
3. Identify the knowledge points.
   - Write a short section named `知识点拆解`.
   - List only the concepts actually used in the solution.
   - Keep each item concise.
4. Write the full solution.
   - Write a section named `解答步骤`.
   - Do not skip substitutions, algebraic transformations, theorem applications, sign changes, case splits, or final simplifications.
   - State the formula, theorem, or method before applying it when that improves clarity.
   - Use LaTeX math throughout: `$...$` for inline math and `$$...$$` for display math.
   - Never place math formulas inside code fences.
5. Produce the Markdown file.
   - Follow `references/output-format.md`.
   - Default to the filename `<source-stem>-解题.md`.
   - If there is no reliable source stem, use `problem-solution.md`.
   - Save the file as UTF-8 text.
6. Run a final quality check.
   - Confirm every asked-for subpart has been answered.
   - Confirm LaTeX delimiters are balanced and renderable.
   - Confirm the final answer is explicit and easy to find.

## Extraction Rules
- If the source is partially unreadable, state which symbols or words are uncertain before presenting the solution.
- If OCR or visual transcription is ambiguous, choose the most defensible interpretation and note the ambiguity briefly.
- If the upload contains multiple problems, split the document into `题目 1`, `题目 2`, and so on, each with its own `知识点拆解`, `解答步骤`, and `最终答案`, unless the user asks for a combined write-up.
- If the problem is not mathematical, keep the same output structure and replace formula-heavy derivation with precise prose.

## Output Expectations
- Keep the write-up readable for a student, not just technically correct.
- Prefer full sentences around important transitions so the reasoning is easy to follow.
- Keep `知识点拆解` brief and `解答步骤` complete.
- Put a short `最终答案` section at the end even when the full derivation already contains the result.

## Reference
- Use `references/output-format.md` for the required Markdown skeleton and math-formatting rules.
