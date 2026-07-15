# Output Format

## Required Structure

Use this structure unless the user asks for a different layout:

```markdown
# 题目解析

## 题目
[整理后的题目原文]

## 知识点拆解
1. [知识点 1]
2. [知识点 2]
3. [知识点 3]

## 解答步骤
1. [从已知条件开始，完整推导]
2. [逐步展开计算或论证]
3. [写出结论]

## 最终答案
[用一到两句话明确写出最后结果]
```

If the source contains multiple problems, repeat this pattern under `# 题目解析` with `## 题目 1`, `## 题目 2`, and matching solution sections for each problem.

## Math Formatting Rules

- Use `$...$` for inline formulas, for example `$a^2+b^2=c^2$`.
- Use `$$...$$` for display formulas and multi-line derivations.
- For multi-line derivations, prefer `aligned` inside display math:

```markdown
$$
\begin{aligned}
f(x) &= (x+1)^2 \\
     &= x^2 + 2x + 1
\end{aligned}
$$
```

- Do not wrap formulas in code fences.
- Keep brackets, braces, and delimiter pairs balanced.
- Use standard LaTeX commands such as `\frac`, `\sqrt`, `\sin`, `\cos`, `\ln`, and `\sum` where appropriate.

## Writing Rules

- Do not skip intermediate transformations when the result depends on them.
- Name the method or theorem before using it when that helps the reader follow the reasoning.
- Make the final answer visually obvious by keeping it in a dedicated `最终答案` section.
