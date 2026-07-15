---
name : pi-tool-workflow
description: 标准化的 pi 工具适配流水线——分析用户需求或者从 Claude Code 源码分析、差异对比、TypeBox 注册实现、验证到 README 文档存档。当用户要求适配 Claude Code 工具、创建自定义 pi 工具、或增强 pi 内置工具时使用。
---

# pi 工具自定义流水线

使用此 skill 将 Claude Code 工具适配到 pi，或从头创建自定义 pi 工具。

## 触发条件

当用户说"适配 Claude Code 的 XXX 工具"、"给 pi 实现一个 XXX 工具"、"对比 pi 和 Claude Code 的 XXX"等。

## 流水线步骤

### 第零步：需求分析

如果用户提到了claude code的 xxx工具，那么进入"E:\vibecoding\Feishu-code\.tmp_openclaudecode"这个claude code的源码目录进行第一步的工作。

否则就开始分析用户的需求，并按照原理、规划、实现的步骤进行分析结构。然后告诉用户你的规划，用户同意之后进行第三步的工具注册。

### 第一步：源码分析

1. 找到 Claude Code 源码中的目标工具：
   ```
   .tmp_openclaudecode/src/tools/{ToolName}/
   ```

2. 读取核心文件：
   - `{ToolName}.ts` 或 `{ToolName}.tsx` — 主逻辑
   - `prompt.ts` — 提示词/描述
   - `utils.ts` — 辅助函数（如有）

3. 同时读取 pi 对应的内置工具源码：
   ```
   pi-coding-agent/dist/core/tools/{toolname}.js
   ```

### 第二步：差异分析

产出对比表，逐项标记：

| 功能 | pi 原版 | Claude Code | 适配？ |
|------|:---:|:---:|:---:|
| 功能1 | ✅/❌ | ✅/❌ | ✅/❌ + 原因 |

关键判断标准：
- **✅ 可适配**：不依赖 Anthropic SDK、不需要 pi 没有的子系统
- **⚠️ 可适配但需依赖**：需要外部二进制/库（如 Python 包），标注依赖即可
- **❌ 不适配**：需要 Anthropic API/LSP 等 pi 无法集成的子系统

### 第三步：工具注册

#### 文件结构

```
~/.pi/agent/extensions/{tool-name}/
├── index.ts        # 入口，export default function(pi)
├── utils.ts        # 辅助模块（如有）
├── shared-state.ts # 共享状态（多工具协同时需要）
└── README.md       # 文档
```

#### 注册模板

```typescript
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

export default function (pi: ExtensionAPI) {
  pi.registerTool({
    name: "tool_name",          // LLM 调用的工具名
    label: "Tool Label",        // UI 显示名
    description: `...`,         // 给 LLM 看的描述
    promptSnippet: "简短介绍",   // 系统提示词中的一行
    promptGuidelines: [         // 使用指南（可选）
      "Use tool_name when...",
    ],

    // ⚠️ 参数 schema 必须用 TypeBox
    parameters: Type.Object({
      // 字符串：Type.String({ description: "..." })
      // 数字：Type.Number({ description: "..." })
      // 可选：Type.Optional(Type.String())
      // 枚举：StringEnum(["a", "b"] as const)  ← 不能用 Type.Union!
    }),

    async execute(toolCallId, params, signal, onUpdate, ctx) {
      // 1. 获取工作目录
      const cwd = ctx.cwd ?? process.cwd();

      // 2. 检查取消信号
      if (signal?.aborted) throw new Error("Operation aborted");

      // 3. 执行业务逻辑
      const result = await doSomething(params);

      // 4. 再次检查取消信号（await 之后）
      if (signal?.aborted) throw new Error("Operation aborted");

      // 5. 返回结果
      return {
        content: [{ type: "text", text: result }],  // 发送给 LLM
        details: { ... },   // 渲染和状态用，不会发给 LLM
      };
    },

    // 可选：自定义 TUI 渲染
    renderCall(args, theme, context) {
      const text = new Text("", 0, 0);
      text.setText(theme.fg("toolTitle", theme.bold("tool_name ")) + ...);
      return text;
    },
    renderResult(result, { expanded }, theme, context) {
      // expanded=false → 紧凑视图
      // expanded=true → 详细视图
      // 返回 undefined → 使用默认文本渲染
    },
  });
}
```

#### 关键注意事项

1. **Schema 必须用 TypeBox**，不能用 zod。枚举用 `StringEnum` 不用 `Type.Union`。
2. **错误通过 throw 报告**，不要 return 错误消息。throw 的 Error 会被标记为 `isError: true`。
3. **必须截断输出**：默认 2000 行 / 50KB。不截断会导致上下文溢出。
4. **检查 AbortSignal**：每个 await 之后检查 `signal?.aborted`。
5. **路径处理**：`@` 前缀要去掉，`~` 要展开。
6. **覆盖内置工具**：注册同名工具即可覆盖 `read/bash/edit/write/grep/find/ls`。
7. **多工具共享状态**：用同目录下的 TypeScript 模块，在 `index.ts` 中统一注册。
8. **文件修改工具**：用 `withFileMutationQueue()` 防止竞态。
9. **尽量少依赖**：优先 Node.js 内置模块；需要外部依赖时必须明确标注，并提供安装命令。

### 第四步：验证

```bash
# 语法检查
python3 -c "
with open('index.ts') as f:
    code = f.read()
assert code.count('{') == code.count('}')
assert code.count('(') == code.count(')')
print('OK')
"

# 结构检查
ls -la ~/.pi/agent/extensions/{tool-name}/

# 加载测试
pi -e ~/.pi/agent/extensions/{tool-name}/
```

### 第五步：文档存档

在工具文件夹下创建 `README.md`，模板：

```markdown
# {tool-name}

> 适配自 Claude Code 的 `{ClaudeCodeToolName}`
> {一句话描述}

---

## 文件结构
（目录树）

---

## 功能对比

| 特性 | Claude Code 原版 | pi 移植版 |
|------|:---:|:---:|
| 功能1 | ✅ | ✅ |
| 功能2 | ✅ | ❌ (原因) |

### 未适配
| 功能 | 原因 |
|------|------|

---

## 工作流
（数据流图）

---

## 使用

\`\`\`bash
pi -e ~/.pi/agent/extensions/{tool-name}/
\`\`\`

---

## 版本历史
| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-26 | 1.0.0 | 初始适配 |
```

### 输出清单

完成一个工具适配后，确认以下文件全部到位：

- [ ] `~/.pi/agent/extensions/{tool-name}/index.ts` — 主逻辑
- [ ] `~/.pi/agent/extensions/{tool-name}/README.md` — 文档
- [ ] 共享状态模块 — 多工具协同时需要
- [ ] 辅助模块 — 可选
- [ ] 桌面分析文档 — `~/Desktop/pi-xxx-vs-claude-xxx.md`

---

## 已适配扩展清单

当用户的 pi agent 加载此 skill 后，应首先自检依赖。已适配的扩展如下：

### 依赖自检脚本

将此脚本保存为 `check_deps.sh`（Linux/macOS）或 `check_deps.ps1`（Windows），运行即可检查所有依赖：

```bash
#!/bin/bash
echo "=== pi 扩展依赖检查 ==="
echo ""

# Python 3
python3 --version 2>/dev/null && echo "✅ Python 3" || echo "❌ Python 3 (缺少)"

# PyPDF2
python3 -c "import PyPDF2" 2>/dev/null && echo "✅ PyPDF2 (pip install PyPDF2)" || echo "❌ PyPDF2 — 运行: pip3 install PyPDF2"

# docx-js (可选)
node -e "require('docx')" 2>/dev/null && echo "✅ docx-js (npm install -g docx)" || echo "⚠️  docx-js (可选) — 运行: npm install -g docx"

echo ""
echo "=== 检查完成 ==="
```

### 扩展详表

| 扩展目录 | 工具 | 必装依赖 | 可选依赖 | 用途 |
|------|------|------|------|------|
| `enhanced-read-write/` | `read` | — | — | 增强读取（文本/图片） |
| `enhanced-read-write/` | `read` (.docx) | Python 3 | — | 读取 Word 文档 |
| `enhanced-read-write/` | `read` (.pdf) | Python 3 + PyPDF2 | — | 读取 PDF |
| `docx/` | `docx_edit` | Python 3 | docx-js | 编辑/创建 Word 文档 |
| `plan-mode/` | `enter_plan_mode` `exit_plan_mode` `verify_plan_execution` + `/plan` | ❌ 零依赖 | — | 计划模式工作流 |
| `web-fetch/` | `web_fetch` | — | — | 网页抓取 |
| `web-search/` | `web_search` | — | — | 网页搜索 |
| `pwsh/` | `pwsh` | PowerShell 7+ | — | PowerShell 终端 |

### 一键安装

```bash
# 必需
pip install PyPDF2        # pip3 install PyPDF2 (macOS/Linux)

# 可选
npm install -g docx       # 用于创建复杂 Word 文档（表格/TOC/图片）
```

### 扩展文件清单

```
~/.pi/agent/extensions/
├── plan-mode/
│   ├── index.ts              # enter_plan_mode / exit_plan_mode / verify_plan_execution
│   ├── utils.ts              # 计划文件管理
│   └── README.md
├── docx/
│   ├── index.ts              # docx_edit (unpack/pack/create)
│   ├── utils.ts              # Python 脚本调用
│   ├── scripts/
│   │   ├── docx_read.py      # .docx → markdown
│   │   ├── docx_unpack.py    # .docx → XML 目录
│   │   ├── docx_pack.py      # XML 目录 → .docx
│   │   └── pdf_read.py       # .pdf → text (需 PyPDF2)
│   └── README.md
└── enhanced-read-write/
    ├── index.ts
    ├── read-tool.ts           # 覆盖内置 read：支持 .docx / .pdf
    ├── edit-tool.ts
    ├── write-tool.ts
    ├── shared-state.ts
    └── README.md
```

---

## 已知 pi 工具与 Claude Code 工具对照表

| pi 工具 | Claude Code 工具 | 是否已增强 | 增强包 |
|---------|-----------------|:---:|--------|
| `read` | `FileReadTool` | ✅ | `enhanced-read-write` |
| `write` | `FileWriteTool` | ✅ | `enhanced-read-write` |
| `edit` | `FileEditTool` | ✅ | `enhanced-read-write` |
| `bash` | `BashTool` | ❌ | |
| `grep` | `GrepTool` | ❌ | |
| `find` | `GlobTool` | ❌ | |
| `ls` | (无直接对应) | ❌ | |
| `web_fetch` | `WebFetchTool` | ✅ | `web-fetch` |
| (无) | `WebSearchTool` | ✅ | `web-search` |
| (无) | `TodoWriteTool` | ❌ | |
| (无) | `AskUserQuestionTool` | ❌ | |
| (无) | `TaskCreateTool`... | ❌ | |
