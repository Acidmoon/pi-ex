---
name: study-article
description: "把 markitdown-ocr 产出的结构化教材小节（sections/）或 abstract_algebra_loop_skill 的 10_final/ 规范 Markdown，进行详解、标注、划重点，生成学习增强版 HTML 文章（按节/按章/全书互联）和章级 PDF。强调准确性与正确性：标注内容必须基于原文，禁止编造。触发场景：对 OCR 后的教材做学习笔记 / 知识点详解 / 考前复习资料 / 公式定理手册 / 课本精读。只处理教材学习场景，不处理通用文章、博客、新闻。"
---

# Study Article — 教材精读与学习文章生成

将 markitdown-ocr 产出的结构化教材小节（或 abstract_algebra_loop_skill 的 10_final/ 规范 Markdown），经"详解+标注"增强后，逐级产出学习 HTML 和 PDF。

## 整体管线

```
markitdown-ocr 产出 / abstract_algebra_loop_skill 10_final/
  ├─ sections/          每节一个 .md 文件（教材原文）
  ├─ 10_final/          规范 Markdown（含概念卡片 + 习题 + 审计）
  └─ fullbook/          全书 .md 文件
         │
         ▼  study-article
  ┌──────────────────────────────┐
  │ Phase 1: Annotate (详解标注)  │  →  annotated-sections/*.md
  │  每节：知识点拆解 + 重点标记    │
  │  + 公式详解 + 例题分析 + 总结   │
  └──────────┬───────────────────┘
             ▼
  ┌──────────────────────────────┐
  │ Phase 2: Plan HTML           │  →  plan/plan.md
  │  规划导航架构 + 交互设计       │
  └──────────┬───────────────────┘
             ▼
  ┌──────────────────────────────┐
  │ Phase 3: Generate HTML       │  →  html/section-1-*.html
  │  逐节生成独立 HTML（完整内容   │
  │  + KaTeX + 主题切换 + 导航）   │  →  html/chapter-*.html
  └──────────┬───────────────────┘  →  html/index.html
             ▼
  ┌──────────────────────────────┐
  │ Phase 4: PDF Export          │  →  pdf/chapter-*.pdf
  │  按章生成，保留标注内容         │
  └──────────────────────────────┘
```

## 产物规范

所有输出必须放在用户指定的 `<project>/html/` 目录下，禁止散落桌面/下载。

| 产物 | 路径 | 说明 |
|------|------|------|
| 标注稿 | `<project>/annotated-sections/*.md` | 每节的详解+标注版 |
| 全书入口 | `<project>/html/index.html` | 搜索 + 章节卡片 + 主题切换 |
| 章级总览 | `<project>/html/chapter-{N}.html` | 整章总览，含节内锚点跳转 |
| 节级 HTML | `<project>/html/section-{N}-{M}.html` | 单节学习页，含完整原文 + 卡片 + 习题 |
| 章级 PDF | `<project>/pdf/chapter-*.pdf` | 每章一个 PDF，适合打印复习 |

**完整 HTML 包应包括（以第一章 7 节为例）：**

```
html/
  index.html              ← 全书入口（搜索 + 章节卡片网格）
  chapter-1.html          ← 章级总览
  section-1-1.html        ← 节级页面（完整内容）
  section-1-2.html
  ...
  section-1-7.html
```

---

## Phase 0 —— Intake（获取教材结构）

输入来源可以是 **markitdown-ocr 原始产物** 或 **abstract_algebra_loop_skill 的规范 Markdown**。

### 来源 A：markitdown-ocr 原始产物

```
<project>/
  sections/      ← 必需（每节一个 .md，含完整原文）
  chapters/      ← 推荐（每章一个 .md）
  fullbook/      ← 可选（全书 .md）
```

如果只有 `pages/`（单页），先调用 markitdown-ocr 的 `merge_book_structure.py` 生成 `sections/`。

### 来源 B：abstract_algebra_loop_skill 的规范 Markdown（推荐）

```
<project>/run_{timestamp}/
  10_final/
    chapter_sec_1.1_xxx.md    ← 符合 specs/md_output_spec.md 规范
    chapter_sec_1.2_xxx.md
    ...
    full_book.md
  03_concepts/concept_cards.yaml  ← 概念卡片（可选，用于增强知识卡）
  07_exercises/exercises.jsonl    ← 习题（可选）
```

来源 B 的优势：已包含结构化 front matter、概念卡片、习题与解答、审计报告。

**确认事项：**
- 教材语言（中文/英文/双语）—— 决定标注语言
- 是否包含数学公式（决定 KaTeX 渲染需求）
- 章节数量确认
- 是否有现成的概念卡片和习题可直接使用

---

## Phase 1 —— Annotate（详解与标注）

核心阶段。对 `sections/*.md` 中每节逐节进行学习增强，产出 `annotated-sections/*.md`。

### 标注规范

**每条标注必须基于原文，禁止编造内容。** 不确定的知识点用 `[待核实: ...]` 标记，不擅自补全。

每节标注稿结构：

```markdown
# {章节}.{节号} {原标题}

## 本节学习目标
- 掌握 ...
- 理解 ...

## 内容目录

（将本节知识点按逻辑顺序重新排列为结构化目录，整理顺序为：
1. 预备知识/背景 → 2. 核心定义/定理 → 3. 方法/算法 → 4. 例题 → 5. 应用/注意）
节内引用编号统一使用本标准格式："定理X.Y"、"定义X.Y"、"例X.Y"。

## 格式预查清单

**公式检查：**
- [ ] 所有行内公式使用 `$...$`，独立公式使用 `$$...$$`
- [ ] 下标正确书写：`$x_{n}$` 不是 `$x_n$`（多字符下标必须加 `{}`）
- [ ] 积分限正确：`\int_{a}^{b}` 不是 `\int_a^b`（多字符限必须加 `{}`）
- [ ] 分数格式：`\frac{分子}{分母}`，不写成 `a/b` 形式
- [ ] 函数名用正体：`\sin`、`\cos`、`\lim`、`\max` 等
- [ ] LaTeX 命令完整无截断：检查所有 `{` 和 `}` 成对匹配
- [ ] 无 OCR 导致的公式错误：如 `$x2$` → `$x^{2}$`、`$x_12$` → `$x_{12}$`

**表格检查：**
- [ ] 表格使用标准 Markdown 语法
- [ ] 列对齐明确：`|:---|:---:| ---:|`
- [ ] 表格每行列数一致
- [ ] 跨页表格在拼接处添加 `[续表]` 标记

**渲染预查（KaTeX 专项）：**
- [ ] 独立公式前后有空行（`$$` 单独一行）
- [ ] `\tag{}` 编号仅在独立公式中使用
- [ ] 行内公式不含 `\begin`/`\end` 环境

> ⚠️ 格式预查是强制步骤，未通过的项目不得进入下一阶段。

## 原文

（教材原文内容，完整保留，一字不差）

## 知识点拆解

### {知识点 1 标题}

**要点：** 核心内容一句话概括
**详解：** 对知识点的展开解释
**公式解析：**（如有公式）
> 公式：$...$
> 变量含义：...
> 推导要点：...
**注意：** 易错点 / 边界条件 / 常见误解

### {知识点 2 标题} ...

## 重点标记

- ⭐ **核心考点**：...
- 📌 **必记结论**：...
- ⚠️ **易错提醒**：...

## 例题解析（如有）

**题目：** ... **思路：** ... **解答：** ... **要点：** ...

## 本节总结

- {要点 1}
- {要点 2}

## 复习自测

> ⚠️ **答案要求**：每道自测题必须附带完整答案。答案用 `<details><summary>点击查看答案</summary>答案内容</details>` 折叠。

1. {问题 1}
   <details><summary>点击查看答案</summary>
   **答案：** {详细答案/解答步骤}
   </details>
```

### 准确性格言

1. **不编造**：原文没说的内容不能假装原文有。
2. **不篡改**：公式、定义、定理一字不差保留原文。
3. **不省略**：所有原文内容必须完整保留在"原文"区块中。
4. **有疑必标**：OCR 识别不清处用 `[OCR 存疑: ...]` 标记。
5. **必整理**：必须先做"内容目录"重组，禁止照搬原文顺序。
6. **必预检**：执行"格式预查清单"。

### 执行方式

每节启动一个独立 sub-agent 做标注。一次最多 5 个并发。每标注完 5 节，主 agent 抽检 1 节。

**🔴 CHECKPOINT：** 全部标注完成后，让用户抽检 2-3 节确认标注风格和准确性。

---

## Phase 2 —— Plan HTML（规划学习网页结构）

### 导航架构

```
全书入口 (index.html)
  └── 第 1 章 标题
      ├── 1.1 节标题 → section-1-1.html
      ├── 1.2 节标题 → section-1-2.html
      └── ...
  └── 第 2 章 标题
      ├── 2.1 节标题 → section-2-1.html
      └── ...
```

**产物结构（推荐——扁平目录，无子文件夹）：**

```
html/
  index.html                    ← 全书入口
  chapter-1.html                ← 章级总览
  section-1-1.html ~ 1-7.html  ← 节级页面
  section-2-1.html ~ 2-8.html  ← 下一章...
```

### 交互设计

- 每节 HTML 顶部固定导航栏：**← 回目录 | ← 上一节 | 下一节 → | 🌓 主题**
- 每节 HTML 有阅读进度条（sticky 顶部）+ 回到顶部按钮（右下角）
- 全书 index.html **卡片网格**：每节一张可点击卡片（含编号、标题、描述），支持搜索筛选
- 公式用 KaTeX 渲染（CDN 加载 `katex.min.css` + `auto-render.min.js`，`throwOnError: false`）
- 深色/亮色模式切换（localStorage 持久化）
- 习题答案用 `<details><summary>` 折叠（默认收起）

### CSS 模板

使用内嵌 **Knuth 学术风格** CSS。如果来源 B 提供了概念卡片 YAML，则自动渲染为彩色左边框知识卡：
- `type-definition` / `type-def`：蓝色 `#2b5797`
- `type-theorem` / `type-thm`：紫色 `#6b3fa0`
- `type-proposition` / `type-fmt`：绿色 `#1a7a3a`
- `type-example` / `type-exm`：金色 `#b8860b`

完整 CSS 模板见 `scripts/knuth-theme.css`（或参照 Phase 3 中内嵌的样式）。

---

## Phase 3 —— Generate HTML（生成节级/章级/全书 HTML）

### 两种生成方式

**方式 A（推荐——有现成规范 Markdown）：** 使用 `scripts/build_study_html.py`

```bash
python scripts/build_study_html.py <run_dir>
```

该脚本会自动：
1. 读取 `10_final/` 下所有 `chapter_sec_*.md` 规范 Markdown
2. 读取 `03_concepts/concept_cards.yaml` 渲染为知识卡片
3. 读取 `07_exercises/exercises.jsonl` 渲染为折叠习题
4. 生成 7 份节级 HTML + 1 份章级总览 HTML + 1 份 index.html
5. 自动验证死链（0 死链要求）

**方式 B（手动——从 annotated-sections/ 自建）：** 按以下规范手写。

### 每节 HTML 结构

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>§{N}.{M} {标题} — 近世代数学习包</title>
  <!-- 内嵌 Knuth CSS（见下方模板）-->
  <!-- KaTeX CDN: katex.min.css + katex.min.js + auto-render.min.js -->
  <!-- throwOnError: false 保证公式报错不阻断阅读 -->
</head>
<body>
  <!-- 顶部固定导航栏 -->
  <div class="top-bar">
    <span>品牌名</span>
    <nav>
      <a href="index.html">← 目录</a>
      <a href="section-{N}-{M-1}.html">← 上一节</a>
      <a href="section-{N}-{M+1}.html">下一节 →</a>
    </nav>
    <button onclick="toggleTheme()">🌓 主题</button>
  </div>
  <!-- 阅读进度条 -->
  <div class="progress-bar"><div class="fill"></div></div>
  <!-- 回到顶部按钮 -->
  <button class="back-to-top" onclick="scrollTo(...)">↑</button>
  <div class="container">
    <h1>§{N}.{M} {标题}</h1>
    <p class="breadcrumb">源文件: <code>{源文件名}</code></p>

    <!-- [可选] 概念卡片（如果 YAML 可用）-->
    <h2>概念卡片</h2>
    <div class="knowledge-card type-def">
      <div class="card-header">卡片标题</div>
      <div class="card-body"><p>卡片内容</p></div>
    </div>

    <!-- 原文内容（完整保留）-->
    <h2>详细内容</h2>
    {完整原文，含定义/定理/证明/例题/公式}

    <!-- [可选] 习题与解答 -->
    <h2>习题与解答</h2>
    <div class="self-test">
      <details><summary>⭐ 题目标题</summary>
        <div class="answer"><p>解答内容</p></div>
      </details>
    </div>
  </div>
</body>
</html>
```

### 每页必须包含的交互功能

| 功能 | 实现方式 | 必需？ |
|------|---------|--------|
| KaTeX 公式渲染 | CDN: `katex.min.css` + `katex.min.js` + `auto-render.min.js` | ✅ |
| `throwOnError: false` | auto-render 配置项 | ✅ |
| 🌓 主题切换 | JS 切换 `[data-theme="dark"]` + localStorage | ✅ |
| 阅读进度条 | `onscroll` 计算 `scrollY / (scrollHeight - innerHeight)` | ✅ |
| 回到顶部 | 右下角固定按钮，`scrollY > 400` 时显示 | ✅ |
| 上一节/下一节导航 | 顶部导航栏链接 | ✅（首节无上、末节无下）|
| 回目录链接 | 指向 `index.html` | ✅ |
| 0 死链 | 所有 `href` 目标文件存在 | ✅ |
| 习题折叠 | `<details><summary>` | 如习题存在则必需 |

### 全书入口 index.html 规范

```html
<!-- 包含 -->
- 书名 + 副标题
- 7 张可点击的章节卡片（编号 + 标题 + 描述 + 箭头）
- 搜索框（前端模糊搜索卡片标题 + data-search 属性）
- 功能标签（"7个小节" "18个概念卡片" "KaTeX公式渲染" "🌓深/亮主题"）
- 顶部导航栏 + 🌓 主题切换 + 📊 进度条 + ↑ 回到顶部
- 使用与节级页面相同的 Knuth CSS 主题
```

### 章级总览 chapter-{N}.html 规范

```html
<!-- 包含 -->
- 章标题 + 小节列表（锚点到各节）
- 各节内容摘要
- 不替代节级页面——详细内容放在 section-{N}-{M}.html
```

### 死链验证

所有 HTML 生成后**必须**做死链检查：

```python
for f in html_dir.rglob("*.html"):
    text = f.read_text()
    for link in re.findall(r'href="([^"]+)"', text):
        if link.startswith(("http", "#", "//", "javascript:")):
            continue
        target = (f.parent / link.split("#")[0]).resolve()
        if not target.exists():
            errors.append(f"{f.name}: dead -> {link}")
```

**🔴 CHECKPOINT：** 死链数必须为 0 才能进入下一阶段。

### HTML 生成异常处理

| 触发条件 | 一线修复 | 仍失败兜底 |
|---------|---------|-----------|
| KaTeX 报错 | 检查 `\\`、`{}` 配对 | `throwOnError: false` 显示源码 |
| 导航链接指向不存在文件 | 修正为本节自身或隐藏 | 用 `<span>` 替代 `<a>` 且 opacity 降低 |
| 暗色模式切换失效 | 检查 CSS 变量覆盖 | 保留亮色 |
| `build_study_html.py` 运行失败 | 检查 Python 版本 + 依赖 | 手动按方式 B 构建 |

---

## Phase 4 —— PDF Export（生成章级 PDF）

### 命名规范

```
pdf/chapter-1-群论基础.pdf
pdf/chapter-2-环和域.pdf
```

### 生成方式

复用 `scripts/html-to-pdf.sh`（基于 headless Chromium）：

```bash
bash scripts/html-to-pdf.sh html/chapter-1.html pdf/chapter-1.pdf
```

### 无浏览器 fallback

如果 headless 浏览器不可用，生成章级 HTML 后引导用户：
```
请在浏览器打开 html/chapter-1.html → Ctrl+P → 另存为 PDF
```

---

## Phase 5 —— Final Review（准确性终审）

### 内容审查
- 标注内容是否有原文未覆盖的编造
- 公式、定义、定理是否与原文一致
- OCR 存疑处是否已标记

### 技术审查
- 所有 HTML 文件可打开
- 死链数 = **0**
- KaTeX 公式渲染无报错
- 暗色/亮色模式正常切换
- 所有习题有完整折叠答案（非空泛）

### 学习质量审查
- 知识点拆解是否清晰
- 节间导航是否便利
- 搜索功能是否可找到目标节

---

## Phase 6 —— Delivery

| 交付物 | 路径 | 必选/可选 |
|--------|------|-----------|
| 全书入口 | `html/index.html` | 必选 |
| 节级 HTML | `html/section-*.html` | 必选 |
| 章级 HTML | `html/chapter-*.html` | 必选 |
| 章级 PDF | `pdf/chapter-*.pdf` | 可选 |
| 标注稿 | `annotated-sections/*.md` | 可选（来源 A 必需品）|

---

## Red Flag Actions

| 红灯动作 | 风险 | 正确做法 |
|---------|------|---------|
| 标注时编造原文没有的内容 | 误导学习 | 详解用"注："标注区分 |
| OCR 存疑处不标记 | 错误信息流入 | 用 `[OCR 存疑]` 显式标记 |
| 省略原文内容 | 学习材料不完整 | "原文"区块必须完整保留 |
| **不自检死链就交付** | 用户点了 404 | 运行死链检查脚本，确保 0 死链 |
| **无 throwOnError: false** | 公式报错阻断整页阅读 | auto-render 配置中加 `throwOnError: false` |
| **节级页面没有导航** | 用户无法上下文跳转 | 顶部固定导航栏包含 回目录/上一节/下一节 |
| **index.html 没有搜索** | 用户没法快速定位 | 必备 `<input oninput="searchTree(q)">` |
| **自测题不给答案** | 读者无法自我验证 | 每道题有完整答案，用 `<details>` 折叠 |
| 产物散落桌面/下载 | 文件污染 | 所有产物放 `<project>/html/` 下 |
| 不跑终审就交付 | 错误未被发现 | Phase 5 审查不可跳过 |
