# Abstract Algebra Loop Skill — Markdown 产出规范

**版本**: 1.0
**适用范围**: `abstract_algebra_loop_skill` 所有下游 .md 产物（`10_final/chapter_*.md`、`10_final/full_book.md`、`06_lessons/*.md` 等）
**目的**: 确保所有 .md 产物格式统一、结构清晰、可被下游工具（study-article、beautiful-article、自定义脚本）可靠消费。

---

## 1. 总体原则

1. **统一 front matter** — 每个 .md 文件以 YAML front matter 开头，声明元数据。
2. **层级严谨** — 标题编号遵循 `# → ## → ### → ####` 四级，禁止跳级。
3. **公式标准化** — 行内 `$...$`，块级 `$$...$$`，遵循 KaTeX 兼容 LaTeX 语法。
4. **区块可解析** — 概念卡片、习题、解答等均用标准 Markdown 语法表达，不依赖 HTML。
5. **页码可追溯** — 每个内容区块标注源页码 `<!-- page: N -->`。
6. **不嵌入 HTML** — 除非必要（如 `<details><summary>` 用于折叠答案），禁止裸 HTML 标签。

---

## 2. Front Matter

每个 .md 文件必须以 `---` 分隔的 YAML front matter 开头。

### 2.1 节级文档（`10_final/chapter_{id}.md`）

```yaml
---
section_id: "1.1"
section_title: "半群"
type: "section"                    # section | chapter | fullbook | lesson
lang: "zh-CN"                      # 文档语言
source_file: "sections/01-02-1.1 半群.md"
source_pages: "0010-0018"          # 页码范围
run_id: "run_2026-06-25_205243"
generated_at: "2026-06-25T21:01:38"
generator: "abstract_algebra_loop_skill"
concept_ids:                       # 本节涉及的概念卡片 ID 列表
  - "semigroup"
  - "group_definition"
  - "element_order"
prerequisites:                     # 本节先决概念
  - "algebraic_system"
teacher_review: "needs_review"     # reviewed | needs_review | rejected
ocr_risks:                         # OCR 风险项
  - page: 15
    item: "U(Z_8) 元素"
    risk: "high"
    note: "笔记原文与标准结果不一致"
---
```

### 2.2 章级文档（`10_final/chapter_full.md` 等）

```yaml
---
chapter_id: "1"
chapter_title: "群论基础"
type: "chapter"
lang: "zh-CN"
source_files:
  - "sections/01-02-1.1 半群.md"
  - "sections/01-03-1.2 群G的子群.md"
  # ...
source_pages: "0010-0049"
run_id: "run_2026-06-25_205243"
generated_at: "2026-06-25T21:01:38"
generator: "abstract_algebra_loop_skill"
section_count: 7
teacher_review: "needs_review"
---
```

### 2.3 全书汇总（`10_final/full_book.md`）

```yaml
---
type: "fullbook"
lang: "zh-CN"
title: "近世代数笔记 — 学习包"
run_id: "run_2026-06-25_205243"
generated_at: "2026-06-25T21:01:38"
generator: "abstract_algebra_loop_skill"
chapter_count: 1
section_count: 7
total_concept_cards: 27
total_exercises: 19
audit_score: 98.5
teacher_review: "needs_review"
---
```

---

## 3. 标题层级约定

```
#  {章节标题}              ← h1：仅用于章级/全书标题，每文件仅一次
  ## {小节标题}            ← h2：小节标题（§1.1、§1.2 等）
    ### {子主题}           ← h3：子主题（"定义"、"定理"、"性质"等）
      #### {条目标题}      ← h4：条目级（单个概念/习题标题）
```

### 规则

| 层级 | 用途 | 出现次数 | 示例 |
|------|------|---------|------|
| `#` | 文档标题 | **恰好 1 次**，紧随 front matter | `# 1.1 半群` |
| `##` | 小节或大区段 | 任意次 | `## 概念卡片`、`## §1.2 子群` |
| `###` | 子主题 | 任意次 | `### 定义1：半群`、`### 例题` |
| `####` | 条目（习题、概念详情） | 任意次 | `#### 练习 1.1-001` |

**禁止**：
- ❌ 跳级：`#` 后直接 `###`
- ❌ 多个 `#` 出现在同一文件（节级文档仅一个 `#`）
- ❌ 无编号的 `#` 标题（除了全书入口文件）

---

## 4. 数学公式规范

### 4.1 行内公式

```
$...$
```

**规则**：
- 行内公式与中文/英文之间**不加空格**（LaTeX 会自动处理间距）
- 多字符下标必须用 `{}`：`$x_{ij}$` 不是 `$x_ij$`
- 函数名用正体：`$\sin x$`，`$\lim_{n\to\infty}$`
- 集合记号：`$\mathbb{Z}$`、`$\mathbb{R}$`

**示例**：
```markdown
设 {G,·} 是半群，且 · 满足结合律，则称 {G,·} 是**半群**，简称 $G$ 是半群。
```

### 4.2 块级公式

```
$$
...
$$
```

**规则**：
- `$$` 独占一行，前后各空一行
- 块级公式内可使用 `\begin{aligned}`、`\tag{}` 等环境
- 多行公式用 `\\` 换行，`&` 对齐

**示例**：
```markdown
$$
\begin{aligned}
(a\cdot b)\cdot c &= a\cdot(b\cdot c) \\
(ab)^{-1} &= b^{-1}a^{-1}
\end{aligned}
$$
```

### 4.3 KaTeX 兼容性

当前规范要求公式在 KaTeX 下可渲染：

| 语法 | 说明 | 示例 |
|------|------|------|
| `\mathbb{}` | 黑板粗体 | `\mathbb{Z}` |
| `\mathcal{}` | 花体 | `\mathcal{A}` |
| `\operatorname{}` | 正体函数名 | `\operatorname{Aut}(G)` |
| `\langle` / `\rangle` | 尖括号 | `\langle a \rangle` |
| `\trianglelefteq` | 正规子群符号 | `H \trianglelefteq G` |
| `\cdots` / `\vdots` / `\ddots` | 省略号 | `a_1, a_2, \cdots, a_n` |
| `\implies` / `\iff` | 逻辑箭头 | `a\in H \iff a^{-1}\in H` |

### 4.4 公式编号约定

```
$$
|a^k| = \frac{n}{(k,n)} \tag{1.1}
$$
```

编号格式：`{章}.{节}.{序号}`（如 `(1.1)`、`(1.2)`）

---

## 5. 段落与区块规范

### 5.1 引用块

```
> 这是引用内容。
```

引用块用于：原文引用、注记、定理陈述。

### 5.2 代码块

````
```text
半群 → 含幺半群 → 群
```
````

代码块语言标签：
- `text`：纯文本流程图/结构图
- `latex`：LaTeX 代码片段
- `python`：Python 代码
- `bash` / `powershell`：命令行

### 5.3 列表

无序列表用 `- `，有序列表用 `1. `：

```markdown
- 第一项
- 第二项
  - 子项（缩进 2 空格）

1. 第一步
2. 第二步
```

### 5.4 表格

```markdown
| 列1 | 列2 | 列3 |
|-----|:---:| ---:|
| 左对齐 | 居中 | 右对齐 |
```

---

## 6. 概念卡片区块格式

概念卡片在最终 .md 中以标准 Markdown 区块呈现：

```markdown
### 半群 (Semigroup)
`semigroup` · 定义 · p.0010

**陈述**：设 {G,·} 是代数系统，且 · 满足结合律，则称 {G,·} 是半群。

**先决条件**：`algebraic_system`、`binary_operation`

**正向例**：
- {ℤ,+} 是半群
- {M_n(ℝ),·} 是半群

**反例**：
- {ℤ,−} 不满足结合律，不是半群

**常见错误**：
- 误以为封闭性 + 结合律自动成立——需验证 ∀a,b,c∈G
```

### 格式规则

| 成分 | 格式 | 必需？ |
|------|------|--------|
| 标题 | `### {概念名}` | ✅ |
| 元数据行 | `` `{id}` · {类型} · p.{页码}`` | ✅ |
| 陈述 | `**陈述**：{文本}` | ✅ |
| 先决条件 | `**先决条件**：{逗号分隔的代码引用}` | ✅ |
| 正向例 | `**正向例**：\n- {项}` | 推荐 |
| 反例 | `**反例**：\n- {项}` | 推荐 |
| 常见错误 | `**常见错误**：\n- {项}` | 推荐 |
| 进阶注记 | `**[进阶]** {内容}` | 可选 |

---

## 7. 习题区块格式

### 7.1 习题条目

```markdown
#### 练习 1.1-001
`ex_1.1_001` · 难度 ⭐⭐ · 概念: `semigroup`

判断以下代数系统哪些是半群，并说明理由：
(1) {ℤ, *}，其中 a*b = a−b
(2) {ℚ, *}，其中 a*b = a+b+ab

<details>
<summary>点击查看答案</summary>

**解答**：(1) 不是半群。反例：(1−2)−3 = −4 ≠ 1−(2−3) = 2。

**评分量规**（共 10 分）：
- [3 分] 正确判断 (1) 不成立并给出反例
- [3 分] 正确判断 (2) 成立并验证结合律

</details>
```

### 7.2 难度标记

| 标记 | 含义 |
|------|------|
| ⭐ | 基础（直接验证、计算）|
| ⭐⭐ | 中等（应用定理）|
| ⭐⭐⭐ | 挑战（综合证明）|
| ⭐⭐⭐⭐ | 进阶（研究导向）|

---

## 8. 页码标记规范

### 8.1 格式

```markdown
<!-- page: NNNN -->
```

### 8.2 规则

- 页码标记在源文档中位于所在页的起始位置
- 在最终 .md 产物中，页码标记**可选保留**（用于精确溯源）
- 若保留，则位于概念卡片或区块的元数据行中：`p.{页码}`

### 8.3 页码范围表示

- 单页：`p.0010`
- 范围：`p.0010-0018`
- 未知：`p.unknown`

---

## 9. 分节与分页标记

### 9.1 水平分隔线

用 `---` 表示主题切换或大区段分隔：

```markdown
---

## 下一个大区段
```

### 9.2 分区标记（兼容下游排版）

下游 CSS 类名 vs Markdown 表达的映射关系：

| 下游 CSS 类 | Markdown 表达 | 说明 |
|-------------|--------------|------|
| `.ra-cover` | front matter `type: "cover"` | 封面页 |
| `.ra-section` | `## {标题}` 或 `---` 后的第一个 `##` | 新节开始 |
| `.break-before` | `---` 上方加 `<!-- break -->` | 强制分页提示 |
| `.ra-lead` | 第一个 `##` 后的首段 | 导语段 |
| `.ra-conclusion` | 末尾 `---` 前的 `## 总结` | 总结段 |

---

## 10. 跨文件引用规范

### 10.1 概念引用

在当前文件内引用其他概念：

```markdown
参见 `group_definition`（群的定义）
```

### 10.2 节间引用

```markdown
详见 [1.2 子群](./chapter_1.2.md)
```

### 10.3 习题引用

```markdown
见练习 `ex_1.1_001`
```

---

## 11. 学习目标区块

每节应在概念卡片之前包含学习目标：

```markdown
## 学习目标

- 掌握 半群、含幺半群、群的定义及相互关系
- 掌握 左/右单位元、左/右逆元的概念及其唯一性
- 掌握 群的等价判别条件
```

---

## 12. 目录区块

节级文档超过 200 行时应包含目录：

```markdown
## 目录

- [半群与群的基本概念](#半群与群的基本概念)
- [运算律](#运算律)
- [元素的阶](#元素的阶)
```

章级和全书级文档**必须**包含目录。

---

## 13. 合规验证

一个合规的 .md 产物应通过以下检查：

1. ✅ Front matter 存在且 YAML 可解析，包含必需的 `type` 和 `lang` 字段
2. ✅ 恰好一个 `#` 标题
3. ✅ 所有 `$...$` 和 `$$...$$` 公式标记成对匹配
4. ✅ 所有 `{` 和 `}` 在 LaTeX 公式中成对匹配
5. ✅ 表格每行有相同数量的 `|` 分隔符
6. ✅ 无裸 HTML 标签（`<details>`/`<summary>` 除外）
7. ✅ 概念卡片的 `**陈述**` 行存在
8. ✅ OCR 风险项在 front matter 的 `ocr_risks` 中记录
9. ✅ `teacher_review` 不是 `"reviewed"` 就是 `"needs_review"`
10. ✅ 中英文混排规范：中文与英文/数字之间加空格

---

## 14. 多文件产物约定

| 文件路径 | 类型 | 说明 |
|---------|------|------|
| `10_final/full_book.md` | `fullbook` | 全书汇总，含全部章节 |
| `10_final/chapter_1.md` | `chapter` | 第 1 章完整文档 |
| `10_final/chapter_1.1.md` | `section` | 第 1.1 节完整文档 |
| `10_final/chapter_1.2.md` | `section` | 第 1.2 节完整文档 |
| `06_lessons/lesson_notes.md` | `lesson` | 讲解笔记（可独立存在） |

### 章级文件结构

```
# {章标题}
## 学习目标
## 章节地图（知识图谱概览）
## 小节汇总
  ### §X.1 {标题}
  #### 概念卡片
  #### 例题
  #### 习题
  ### §X.2 {标题}
  ...
## 本书总结（可选）
```

### 全书文件结构

```
# 全书标题
## 目录（自动生成）
## 第 1 章
  ...（逐章嵌入，每章以 --- 分隔）
## 第 2 章
  ...
```
