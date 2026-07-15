---
name: skill-creator
description: 创建和优化技能的技能。收到以下请求时触发：创建新技能、修改现有技能、评估技能质量、给 skill 打分、运行测试用例、优化技能触发词。即使用户只是说"把这个做成 skill"、"帮我写个 skill"、"能不能把这个流程做成 skill"也应触发。
---

# Skill Creator（技能工厂）

一个帮用户创建新 skill、迭代改进现有 skill 的工作流。

简单来说，创建 skill 的过程就是：

- 搞清楚这个 skill 要做什么、怎么做
- 写一份草稿
- 设计几个测试 prompt，用带着 skill 的 Claude 去跑一遍
- 帮用户评估输出效果（定性 + 定量）
- 根据反馈修改 skill
- 重复以上步骤直到满意

你的工作是判断用户当前处于哪个阶段，然后从那里开始推进。比如用户说"我想做一个整理文件的 skill"，你就帮他做需求分析、写草稿、设计测试、跑评估、迭代。

如果用户已经有了 skill 草稿，直接跳到测试和评估环节。如果用户说"不用搞那么复杂，直接写就行"，那就简化流程，不用强求每个步骤都走完。

---

## 沟通风格

使用中文与用户交流。技术术语（JSON、CLI、API 等）可保留英文，但解释和引导用中文。根据用户的表述判断技术水平——如果用户问"这个 JSON 是啥"，就简单解释一下；如果用户直接甩了一段代码，就不用过多铺垫。

---

## 创建新 skill

### 第 1 步：需求捕获

先搞清楚用户想要什么。对话里可能已经包含了用户的工作流（比如用户说"把我刚才的操作做成一个 skill"），那就从对话历史里提取：用了哪些工具、操作顺序、用户纠正过什么、输入/输出格式是什么。用户可能需要补充一些遗漏信息。

向用户确认以下 4 个问题：

1. **这个 skill 要让 Claude 做什么？**（核心功能）
2. **什么场景下触发？**（用户说什么话时应该调用这个 skill）
3. **输出格式是什么？**（文件、代码、表格、还是对话回复）
4. **需要测试用例吗？**——输出可客观验证的 skill（文件转换、数据提取、代码生成、固定工作流）适合加测试；输出偏主观的 skill（写作风格、艺术设计）通常不需要。根据 skill 类型给用户建议，但让用户做最终决定。

🔴 **CHECKPOINT**：把以上确认结果汇总给用户，等用户说"可以"再进入下一步。

### 第 2 步：深入调研

主动询问边界情况：输入格式有哪些变体、有没有示例文件、成功标准是什么、有没有依赖的工具或库。

如果当前环境有可用的 MCP 工具，用它们来查资料（查文档、搜类似 skill、找最佳实践），减少用户的沟通成本。可以并行用子代理做调研。

### 第 3 步：编写 SKILL.md

根据用户访谈结果，填充以下内容：

- **name**：技能标识符，英文短横线式（如 `file-organizer`）
- **description**：触发条件和功能描述。这是 skill 被调用的核心机制——写入"做什么"和"何时触发"。**当前 Claude 对 skill 有"触发不足"的倾向**，所以 description 可以写得"pushy"一点。不要只写功能，要写具体触发场景：
  - ❌ 反面：`Formats Markdown tables`
  - ✅ 正面：`整理 Markdown 表格格式。当用户说"表格乱了"、"帮我排一下表格"、"对齐一下表格"、"table 格式不对"、或要求格式化 Markdown 文档中的表格时触发。`
- **compatibility**：需要的工具和依赖（可选，很少需要）
- **正文**：skill 的具体指令

### Skill 写作指南

#### Skill 目录结构

```
skill-name/
├── SKILL.md（必需）
│   ├── YAML frontmatter（name、description 必需）
│   └── Markdown 正文
└── 附带资源（可选）
    ├── scripts/    —— 确定性/重复性任务的脚本
    ├── references/ —— 按需加载到上下文的文档
    └── assets/     —— 输出中使用的文件（模板、图标、字体）
```

#### 渐进式加载

Skill 采用三级加载：

1. **元数据**（name + description）—— 始终在上下文中（约 100 词以内）
2. **SKILL.md 正文**—— skill 触发时加载（建议 500 行以内）
3. **附带资源**—— 按需加载（不限大小，脚本可执行而不加载全文）

**关键原则：**
- SKILL.md 控制在 500 行以内，快接近时加一层目录结构
- 引用文件时写清楚什么情况下需要读它
- 大文件（>300 行）要加目录索引

#### 安全性原则

skill 不得包含恶意代码、漏洞利用脚本或任何危害系统安全的内容。skill 的意图不应让用户在了解后感到意外。拒绝制作误导性 skill 或用于越权访问、数据窃取的 skill。角色扮演类（如"假装你是 XX"）没问题。

#### 写作规范

指令用祈使句。

**定义输出格式：**
```markdown
## 报告结构
严格按以下模板输出：
# [标题]
## 摘要
## 关键发现
## 改进建议
```

**示例写法：**
```markdown
## 提交信息格式
**示例 1：**
输入：为用户登录加 JWT 认证
输出：feat(auth): 实现 JWT 登录认证
```

#### 写作风格

向模型解释"为什么"比堆砌"必须/禁止"更有效。用通感（theory of mind）让模型理解意图，让 skill 通用而非死抠具体例子。先写草稿，然后用新眼光看一遍再改进。

#### 反模式清单

创建 skill 时的常见错误。每轮迭代前对照检查：

| # | 反模式 | 为什么有害 | 替代做法 |
|---|--------|-----------|---------|
| 1 | **描述过于笼统** | 触发词不够具体，需要时不会被调用 | description 同时写"做什么"和"何时触发"，包含 3-5 个中文触发场景 |
| 2 | **过度约束** | 大量"必须/禁止/永远"让输出僵硬 | 解释"为什么"，让模型理解意图而非死记规则 |
| 3 | **跳过测试直接发布** | 不确定 skill 能不能正常工作 | 至少设计 2 个测试 prompt 跑一遍 |
| 4 | **只写正常流程** | 出问题时 AI 不知道怎么办 | 每个关键步骤加"如果 XX 失败 → 做 YY"的 fallback |
| 5 | **一轮改太多** | 改好了还是改坏了说不清原因 | 每轮只改一个维度，改完评估再决定下一步 |
| 6 | **过度拟合测试用例** | skill 只对测试 prompt 有效，换个场景就不好用了 | 测试 prompt 要多样化，理解反馈的深层含义而不是针对性修补 |
| 7 | **不保留旧版本** | 改坏了无法回滚 | 每次改之前备份（cp SKILL.md SKILL.md.bak）或用 git 管理 |
| 8 | **写 AI 腔废话** | "首先其次综上说白了"等填充词浪费 token | 直接写指令，简洁利落 |

#### 测试用例

写好 skill 草稿后，设计 2-3 个贴近真实场景的测试 prompt——就是用户真的会说的话。展示给用户：

> "我设计了以下几个测试场景，你看看合不合适？需要加一两个吗？"

🔴 **CHECKPOINT**：等用户确认测试 prompt 后再保存和运行。用户可能想增删改。

确认后保存到 `evals/evals.json`。先只写 prompt，断言稍后补：

```json
{
  "skill_name": "example-skill",
  "evals": [
    {
      "id": 1,
      "prompt": "用户的测试输入",
      "expected_output": "期望输出的简单描述",
      "files": []
    }
  ]
}
```

完整 schema 见 `references/schemas.md`（含后续要补的 `assertions` 字段）。

---

## 运行和评估测试用例

以下步骤是连贯的流程，不要中途停下。不要使用 `/skill-test` 或其他测试工具。

测试结果放在 `<skill-name>-workspace/` 目录（与 skill 目录平级）。按迭代组织：`iteration-1/`、`iteration-2/`……每个迭代内每个测试用例一个目录，用描述性名称命名。

### 第 1 步：同时启动所有运行（带 skill AND 基线）

每个测试用例同时启动两个子代理——一个带 skill，一个不带。不要分批启动。

**带 skill 运行：**

```
执行以下任务：
- Skill 路径：<path-to-skill>
- 任务：<测试 prompt>
- 输入文件：<如果有的话>
- 保存输出到：<workspace>/iteration-N/eval-ID/with_skill/outputs/
- 需要保存的内容：<用户关心的文件>
```

**基线运行**（相同 prompt，基线类型取决于上下文）：
- **创建新 skill**：不带任何 skill，存到 `without_skill/outputs/`
- **改进现有 skill**：使用旧版本。改之前先快照（`cp -r <skill-path> <workspace>/skill-snapshot/`），基线子代理指向快照，存到 `old_skill/outputs/`

为每个测试用例写 `eval_metadata.json`（断言可以暂时留空）。用描述性名称命名，不要叫"eval-0"：

```json
{
  "eval_id": 0,
  "eval_name": "描述性名称",
  "prompt": "用户的测试输入",
  "assertions": []
}
```

### 第 2 步：运行期间起草断言

不要干等——这段时间可以用来写定量断言。向用户解释每条断言检查什么。

好的断言是可客观验证的。主观输出的 skill（写作、设计风格）更适合定性评估，别硬写断言。

写好之后更新 `eval_metadata.json` 和 `evals/evals.json`。

### 第 3 步：运行完成后收集计时数据

每个子代理完成时会返回 `total_tokens` 和 `duration_ms`。立即保存到 `timing.json`：

```json
{
  "total_tokens": 84852,
  "duration_ms": 23332,
  "total_duration_seconds": 23.3
}
```

这是唯一的抓取机会——通知过了就不会再有。每条通知到达时立即处理，不要攒着批量处理。

🔴 **CHECKPOINT**：确认所有子代理已跑完，timing.json 已收齐。如果有测试因超时或异常没跑完，在 `grading.json` 的 note 字段里记一笔然后继续，不卡流程。

### 第 4 步：评分、汇总、启动查看器

所有运行完成后：

1. **给每条运行评分**——启动评分子代理（或内联评分），读取 `agents/grader.md`，逐条评估断言。结果存到 `grading.json`。grading.json 的 `expectations` 数组必须用 `text`、`passed`、`evidence` 三个字段（不是 `name`/`met`/`details`），查看器依赖这些字段名。能用脚本自动化检查的断言就写脚本跑，比肉眼检查快且可靠。

2. **汇总成 benchmark**——运行汇总脚本：
   ```bash
   python -m scripts.aggregate_benchmark <workspace>/iteration-N --skill-name <name>
   ```
   生成 `benchmark.json` 和 `benchmark.md`，包含通过率、耗时、token 数等指标。手动生成 benchmark.json 的话，参考 `references/schemas.md` 里的 schema。

3. **分析师审查**——阅读 benchmark 数据，看聚合统计掩盖了什么模式。参考 `agents/analyzer.md` 的"Analyzing Benchmark Results"章节：检查有没有不管有没有 skill 都通过的断言（无区分度）、方差大的测试（可能不稳定）、时间/token 的权衡。

4. **启动查看器**：
   ```bash
   nohup python <skill-creator-path>/eval-viewer/generate_review.py \
     <workspace>/iteration-N \
     --skill-name "my-skill" \
     --benchmark <workspace>/iteration-N/benchmark.json \
     > /dev/null 2>&1 &
   VIEWER_PID=$!
   ```
   第 2+ 轮迭代加上 `--previous-workspace <workspace>/iteration-<N-1>`。

   **无桌面环境：** 如果打不开浏览器，用 `--static <输出路径>` 生成静态 HTML 文件代替启动服务器。用户看完点击"Submit All Reviews"会下载 `feedback.json`，把文件放到 workspace 目录供下一轮使用。

5. **告知用户**：查看器已打开，分"输出"和"基准"两个标签页——输出页逐个查看测试结果并留反馈，基准页看定量对比。看完回来告诉我。

### 查看器里有什么

**"输出"标签页**一次显示一个测试用例：
- **Prompt**：给模型的任务
- **Output**：skill 生成的文件
- **Previous Output**（第 2+ 轮）：上一轮的输出，可折叠
- **Formal Grades**（如有评分）：断言通过/失败，可折叠
- **Feedback**：文本框，输入即自动保存
- **Previous Feedback**（第 2+ 轮）：上次的反馈

**"基准"标签页**显示统计摘要：通过率、耗时、token 用量，按配置分组。

用上一页/下一页按钮或键盘方向键切换。看完点击"Submit All Reviews"保存所有反馈到 `feedback.json`。

### 第 5 步：读取反馈

用户说看完了之后，读取 `feedback.json`：

```json
{
  "reviews": [
    {"run_id": "eval-0-with_skill", "feedback": "图表缺了坐标轴标签，改一下", "timestamp": "..."},
    {"run_id": "eval-1-with_skill", "feedback": "", "timestamp": "..."},
    {"run_id": "eval-2-with_skill", "feedback": "完美，就这样", "timestamp": "..."}
  ],
  "status": "complete"
}
```

空反馈 = 用户觉得没问题。把改进精力集中在有具体意见的测试用例上。

完事后关掉查看器：

```bash
kill $VIEWER_PID 2>/dev/null
```

---

## 常见失败场景与处理

| # | 场景 | 触发条件 | 处理动作 |
|---|------|---------|---------|
| 1 | **子代理无法启动** | Spawn 后超时（>60s 无响应） | 降级为串行执行，在同一个对话中逐一处理；仍失败则跳过该测试，记 `subagent_timeout` |
| 2 | **子代理输出格式异常** | 返回内容不可解析或缺少预期文件 | 重跑 1 次；仍失败则标 `output_error`，后续人工审查 |
| 3 | **工作区目录创建失败** | 路径含非法字符或权限不够 | 告知用户路径问题，退回到 `$TMPDIR/skill-creator-workspace/` |
| 4 | **查看器端口被占用** | 启动时端口已被占用 | 自动试端口 +1（8080→8081→8082），最多试 5 次；全占满则用 `--static` 输出 HTML |
| 5 | **feedback.json 找不到** | 用户说"看完了"但文件不存在 | 提醒用户是否点了"Submit All Reviews"并下载了文件 |
| 6 | **浏览器打不开** | `webbrowser.open()` 失败或无 DISPLAY | 自动降级到 `--static` 模式，告知用户 HTML 文件路径 |
| 7 | **脚本文件缺失** | `python -m scripts.xxx` 报 ModuleNotFoundError | 检查 `scripts/` 目录是否存在；如果不在标准路径，提醒用户检查安装 |
| 8 | **benchmark 汇总无输出** | benchmark.json 为空或缺少关键字段 | 检查 gradings.json 是否已生成；没有的话跳过 benchmark，只做定性对比 |
| 9 | **旧查看器进程残留** | 端口被占用但不是其他应用 | `lsof -ti:8080 \| xargs kill` 清理旧进程再重试；或用 `--port 0` 随机选端口 |

**原则**：先尝试自动恢复，恢复不了就告诉用户具体原因和备选方案，绝不静默跳过。

---

🔴 **CHECKPOINT**：进入改进循环前，确认已经收集到完整的用户反馈。如果用户没提具体意见，至少确认他已看过测试输出。没反馈就改，大概率白改。

---

## 改进 skill（核心循环）

测试跑完了，用户也看过了，现在根据反馈让 skill 变得更好。

### 改进思路

1. **从反馈中泛化**。skill 将来会被用在无数不同的 prompt 上，不只是在你们迭代的那两三个测试用例上。如果 skill 只对那几个例子有效，那就是个废品。不要做过度拟合的小修小补，遇到顽固问题，换个思路或者换种表达方式试试。

2. **保持精简**。去掉没用的部分。读 transcript（不只是最终输出）——如果 skill 让模型花大量时间做无效操作，删掉那些部分，重新测试。

3. **解释为什么**。努力向模型解释每个指令背后的原因。今天的 LLM 很聪明，它们有不错的通感能力，理解了意图之后可以超出死板指令的局限。如果发现自己写了满篇的"必须/禁止/永远"，这是个危险信号——退一步想想怎么解释原因。这比堆砌规则更人性化，也更有效。

4. **寻找跨测试用例的重复工作**。读 transcript，看所有子代理是不是各自写了同样的辅助脚本。如果 3 个测试用例各写了一个 `create_docx.py`，这就是强烈的信号：应该把这个脚本打包进 skill。写一次，放 `scripts/` 里，让 skill 直接调用。这样每个用这个 skill 的人都不用重新发明轮子。

### 迭代循环

改进后：

1. 把改进写到 SKILL.md
2. 重新跑所有测试用例到 `iteration-<N+1>/`，包括基线
3. 启动查看器，`--previous-workspace` 指向上一次迭代
4. 等用户看完并反馈
5. 读反馈，再改进，再重复

持续直到：
- 用户说满意了
- 所有反馈都是空的（一切正常）
- 改不动了（边际收益趋近于零）

---

## 进阶：盲评对比

需要更严谨地比较两个版本时（比如用户问"新版到底是不是更好？"），可以用盲评系统。读 `agents/comparator.md` 和 `agents/analyzer.md`。基本思路：把两份输出交给独立子代理，不告诉它哪份是哪份，让它评判质量。

可选功能，大部分用户用不到。人工评审循环通常就够了。

---

## 描述优化（Description Optimization）

🛑 **STOP — 先确认：** 在执行描述优化之前，确保 skill 核心逻辑和测试已经迭代到位。描述优化只改 frontmatter 里的 description，不改功能。如果 skill 还在改功能阶段，先改完功能再优化触发率。

SKILL.md 的 description 字段是 Claude 判断是否调用 skill 的核心机制。创建或改进完 skill 后，提供描述优化服务。

### 第 1 步：生成触发词评估集

生成 20 条评估查询——混合"应该触发"和"不应触发"的场景。保存为 JSON：

```json
[
  {"query": "用户输入", "should_trigger": true},
  {"query": "另一条输入", "should_trigger": false}
]
```

查询内容要贴近真实用户会说的话，用中文。不抽象的请求，而是具体场景：文件名、个人背景信息、列名和值、公司名、URL。长短混合。

❌ 反面例子：`"整理一下这个表格"`、`"帮我把这个 PDF 转成 Excel"`

✅ 正面例子：`"我老板发了个 Excel 文件过来，叫'Q4 销售数据最终版 v2.xlsx'，在下载文件夹里。她让我加一列算利润率，收入在 C 列，成本在 D 列。"`

**应该触发**的查询（8-10 条）：覆盖不同的措辞风格——有些正式，有些口语化。包括用户没有明确提到文件名但明显需要的场景。

**不应触发**的查询（8-10 条）：最有价值的是"擦边球"——关键词重叠但实际需要的是另一个功能。相邻领域、模棱两可的表述。不要让负面例子太简单（比如给 PDF skill 配"写一个斐波那契函数"的负面测试就没意义）。

### 第 2 步：让用户审核

用 HTML 模板展示评估集给用户：

1. 读取 `assets/eval_review.html` 模板
2. 替换占位符
3. 生成临时 HTML 文件并打开
4. 用户可以增删改、切换 should_trigger，然后点"Export Eval Set"
5. 文件下载到 `~/Downloads/eval_set.json`

这一步很重要——垃圾评估集只能产出垃圾描述。

### 第 3 步：运行优化循环

告知用户："这个需要跑一会儿，我在后台跑，隔段时间看看进度。"

保存评估集到 workspace，然后在后台运行：

```bash
python -m scripts.run_loop \
  --eval-set <path-to-trigger-eval.json> \
  --skill-path <path-to-skill> \
  --model <model-id-powering-this-session> \
  --max-iterations 5 \
  --verbose
```

用当前 session 的 model ID，这样触发测试和用户实际体验一致。

跑的时候每隔一段时间看看输出，给用户更新进度。

### Skill 触发机制说明

理解触发机制有助于设计更好的评估查询。Skill 以 name + description 的形式出现在 Claude 的可用技能列表中，Claude 根据 description 决定是否调用。关键在于：**Claude 只在任务不能轻松自己处理时才会调用 skill**。简单的一步查询（如"读这个 PDF"）就算 description 完全匹配也可能不触发。复杂的、多步的、专业化的查询更容易触发。

所以评估查询要足够有分量，让 Claude 觉得"这个需要查一下 skill"。简单的"读文件"是垃圾测试用例。

### 第 4 步：应用结果

从 JSON 输出中取出 `best_description`，更新 skill 的 frontmatter。展示改前/改后对比和分数变化。

---

## 打包与交付

检查当前环境是否有 `present_files` 工具。如果有，打包 skill 并展示给用户：

```bash
python -m scripts.package_skill <path/to/skill-folder>
```

打包后告诉用户 `.skill` 文件的路径。

---

## Claude.ai 专属说明

在 Claude.ai 上，核心流程一样（写稿→测试→评审→改进→重复），但因为 Claude.ai 没有子代理，以下需要调整：

**运行测试**：没有子代理意味着不能并行。每个测试用例自己读 SKILL.md 然后照着执行。一个个来。跳过基线，直接用 skill 完成用户任务。

**评审结果**：如果打不开浏览器，直接在对话里展示结果。每个测试用例展示 prompt 和输出。如果是文件（docx、xlsx 等），保存到文件系统并告知用户路径。

**基准测试**：跳过。依赖基线的对比在没有子代理时没有意义。

**描述优化**：`scripts.run_loop` 需要 `claude -p` 命令（仅 Claude Code 可用）。在 Claude.ai 上跳过。

**盲评对比**：需要子代理，跳过。

**打包**：`package_skill.py` 只要有 Python 和文件系统就能用。

**更新已有 skill**：用户可能是让你更新现有 skill 而非新建。这时：
- **保留原名**。注意 skill 的目录名和 `name` 字段，不要改。如果已安装的 skill 叫 `research-helper`，输出就应该是 `research-helper.skill`
- **复制到可写位置再编辑**。已安装的 skill 路径可能是只读的。复制到 `/tmp/skill-name/`，在那里编辑，然后从那里打包

---

## Cowork 专属说明

- 有子代理，所以主流程（并行跑测试、跑基线、评分等）都可以用。（但如果频繁超时，串行跑也可以）
- 没有浏览器，生成查看器时用 `--static <输出路径>` 生成 HTML 文件，给用户一个链接
- **一定要生成查看器**：跑完测试后，不管在 Cowork 还是 Claude Code，都应该运行 `generate_review.py` 生成查看器让人看，而不是自己读完输出来判断。切记！
- 反馈机制不同：由于没有运行中的服务器，用户点"Submit All Reviews"会下载 `feedback.json`。你可以读取这个文件。
- 描述优化（`run_loop.py`/`run_eval.py`）在 Cowork 下应该能用，因为它走 `claude -p` 子进程而不是浏览器。但等到 skill 全部改完、用户确认后再做。
- **更新已有 skill**：遵循 Claude.ai 章节中的更新指引。

---

## 参考文件

`agents/` 目录包含给子代理的专属指令。需要启动对应子代理时阅读：

- `agents/grader.md` —— 如何评估断言与输出的匹配
- `agents/comparator.md` —— 两份输出的盲评对比
- `agents/analyzer.md` —— 分析为什么一个版本比另一个好

`references/` 目录包含附加文档：

- `references/schemas.md` —— evals.json、grading.json 等的 JSON 结构

---

### 重要：所有创建的 skill 必须使用中文

通过本 skill 创建的每一个新 skill，必须遵守以下规则：

- **frontmatter description**：使用中文编写，包含中文触发词
- **正文**：使用中文编写（技术术语可保留英文）
- **测试 prompt**：使用中文，贴近中文用户的表达习惯
- **输出模板**：中文标题和说明
- **示例**：使用中文场景（如中国的软件名、常见的中文工作场景）
- **用户沟通**：全程中文

这条规则优先级高于其他所有写作规范。
