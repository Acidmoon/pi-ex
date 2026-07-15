# plan-mode

> 适配自 Claude Code 的 `EnterPlanModeTool`、`ExitPlanModeV2Tool`、`VerifyPlanExecutionTool`
> 按 OpenSpec 规范生成计划文件结构
> **新增：Plan-Work 一体化流程，借鉴 pi-agent-flow 设计理念**

---

## 文件结构

```
~/.pi/agent/extensions/plan-mode/
├── index.ts        # 主逻辑：工具和命令注册
├── utils.ts        # 辅助函数：文件操作、状态管理、验证
├── types.ts        # 类型定义：StatusFile, BudgetConfig, ValidationResult
└── README.md       # 文档
```

---

## 功能对比

| 特性 | Claude Code 原版 | pi 移植版 |
|------|:---:|:---:|
| 进入计划模式（只读探索） | ✅ `EnterPlanMode` | ✅ `enter_plan_mode` + `/plan` 命令 |
| 退出计划模式（提交审批） | ✅ `ExitPlanMode` | ✅ `exit_plan_mode` |
| 验证计划执行进度 | ✅ `VerifyPlanExecution` (需环境变量) | ✅ `verify_plan_execution` |
| OpenSpec 格式计划文件 | ✅ `proposal.md`/`design.md`/`tasks.md` | ✅ 完整支持 |
| 任务统计与进度条 | ❌ | ✅ 新增特性 |
| **Plan-Work 一体化流程** | ❌ | ✅ **新增特性** |
| **结构化状态追踪 (status.json)** | ❌ | ✅ **新增特性** |
| **复杂度预算管理** | ❌ | ✅ **新增特性** |
| **自动验证循环** | ❌ | ✅ **新增特性** |
| **执行模式 (/work)** | ❌ | ✅ **新增特性** |
| 权限系统 (mode:plan/auto/default) | ✅ | ❌ 用文件锁 `.plan-mode-lock` 替代 |
| prePlanMode 状态恢复 | ✅ | ❌ 简化处理 |
| allowedPrompts 权限请求 | ✅ (Ant only) | ❌ 超出范围 |
| 计划文件持久化/快照 | ✅ (CCR) | ❌ 简化处理 |

### 未适配

| 功能 | 原因 |
|------|------|
| 权限模式切换 (plan/auto/default) | pi 无对应权限子系统，用文件锁标记模式 |
| prePlanMode 回退 | pi 无此概念 |
| allowedPrompts | Claude Code Ant 专有功能 |
| Teammate/Agent Swarms 协作审批 | 超出范围 |
| Transcript classifier / auto-mode gate | pi 无对应子系统 |

---

## 工作流

### 模式一：传统 Plan 模式（规划 + 手动执行）

```
用户请求非简单任务
        │
        ▼
┌──────────────────┐
│ enter_plan_mode  │  → 创建 .pi/plans/{slug}/
│ (进入计划模式)    │     proposal.md / design.md / tasks.md / specs/
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  探索 + 写计划    │  → 只读代码库，只写计划文件
│  (只读 + 设计)    │     read / grep / find / write(plan files)
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ exit_plan_mode   │  → 读取计划文件，展示给用户审批
│ (提交审批)        │     审批后退出计划模式，恢复写入权限
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│   编码实现        │  → 按 tasks.md 顺序实现
│                  │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ verify_plan      │  → 读取 tasks.md 检查完成状态
│ _execution       │     展示进度条 + 任务详细状态
│ (验证执行)        │
└──────────────────┘
```

### 模式二：Plan-Work 一体化流程（推荐 ⭐）

```
用户请求 /plan-work <description>
        │
        ▼
┌──────────────────┐
│ enter_plan_mode  │  → Phase 1: 规划阶段
│ (规划)            │     OpenSpec 规范：proposal/design/tasks/specs
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ exit_plan_mode   │  → 审批通过
│ (审批)            │     自动创建 status.json
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ start_work       │  → Phase 2: 执行阶段
│ (执行)            │     复杂度预算：quick/standard/deep
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  实现任务 N       │  → 按 tasks.md 顺序实现
│                  │     每个任务完成后 mark_task_done
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ validate_task    │  → 验证任务质量
│ (验证)            │     syntax / logic / integration
└────────┬─────────┘
         │
         ├─── 失败 ──→ 修复 → 重新验证
         │
         ├─── 成功 ──→ 继续下一个任务
         │
         ▼
┌──────────────────┐
│ verify_plan      │  → 最终验证
│ _execution       │     确认计划完全实现
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ 完成              │  → 输出结构化总结
└──────────────────┘
```

### 模式三：独立执行模式（从现有计划继续）

```
用户请求 /work <plan-name>
        │
        ▼
┌──────────────────┐
│ start_work       │  → 从现有计划进入执行模式
│                  │     读取 tasks.md，恢复进度
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ 继续执行          │  → 从上次暂停的位置继续
│                  │     按 tasks.md 顺序实现
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ 完成              │  → 输出结构化总结
└──────────────────┘
```

### 计划文件示例（OpenSpec 格式）

```
.pi/plans/add-dark-mode/
├── proposal.md        # Intent, scope, capabilities, impact
├── design.md          # Technical approach, decisions, risks
├── tasks.md           # Implementation checklist - [ ] / - [x]
├── status.json        # 结构化状态追踪（自动生成）
└── specs/
    └── ui/
        └── spec.md    # Delta: ADDED/MODIFIED/REMOVED requirements
```

---

## 依赖

| 依赖 | 需要？ |
|------|:---:|
| 外部依赖 | ❌ **零依赖** — 纯 Node.js 内置模块 (fs/path) |

开箱即用，无需安装任何东西。

---

## 使用

```bash
pi -e ~/.pi/agent/extensions/plan-mode/
```

### 方式一：Plan-Work 一体化流程（推荐 ⭐）

```
👤 /plan-work 实现 dark mode
🤖 [自动进入计划模式，创建 .pi/plans/add-dark-mode/]
   Phase 1: 规划阶段
   AI 探索代码库、编写计划文件...
   [exit_plan_mode]
   Plan approved. Starting work mode...
   Phase 2: 执行阶段
   [start_work complexity="standard"]
   AI 开始实现任务...
   [mark_task_done task_id="1.1"]
   [validate_task task_id="1.1" validation_type="integration"]
   [mark_task_done task_id="1.2"]
   ...
   [verify_plan_execution]
   ✅ All tasks complete!
```

### 方式二：传统 Plan 模式

```
👤 /plan 帮我实现 dark mode
🤖 [自动进入计划模式，创建 .pi/plans/add-dark-mode/]
   AI 探索代码库、编写计划文件...
   [exit_plan_mode]
   展示计划，等待审批
(AI 等你确认)
AI: 开始实现 tasks.md 中的任务...
```

### 方式三：独立执行模式

```
👤 /work add-dark-mode
🤖 [从现有计划进入执行模式]
   读取 tasks.md，恢复进度...
   [start_work]
   AI 继续实现任务...
```

### 方式四：让 AI 自动判断

```
👤 帮我实现 dark mode
🤖 [enter_plan_mode plan_name="add-dark-mode"]  ← AI 自己判断是否需要规划
```

### 典型对话流（Plan-Work 一体化）

```
You:    /plan-work 实现 dark mode
AI:     [enter_plan_mode plan_name="add-dark-mode"]
        创建计划文件结构，进入只读模式
AI:     [read] 探索现有主题系统...
AI:     [grep] 查找颜色定义...
AI:     [write proposal.md] 写入方案
AI:     [write tasks.md] 写入任务清单
AI:     [exit_plan_mode]
        展示完整计划，请求审批
(You: 确认计划)
AI:     [start_work complexity="standard"]
        进入执行模式，预算: 20分钟/50k tokens
AI:     [read] 实现任务 1.1...
AI:     [write] 修改文件...
AI:     [mark_task_done task_id="1.1"]
        Task 1.1 marked done. Progress: 1/8 (12%)
AI:     [validate_task task_id="1.1" file_paths="[...]" validation_type="integration"]
        ✅ PASSED
AI:     [read] 实现任务 1.2...
        ...
AI:     [verify_plan_execution]
        ████████████████████ 100% (8/8 tasks) ✅
        All tasks complete!
```

---

## 新增工具说明

### 执行模式工具

| 工具 | 说明 |
|------|------|
| `start_work` | 进入执行模式，设置复杂度预算 |
| `pause_work` | 暂停执行，保存进度 |
| `resume_work` | 恢复执行 |
| `validate_task` | 验证任务质量 |

### 命令

| 命令 | 说明 |
|------|------|
| `/plan` | 传统计划模式 |
| `/work <plan-name>` | 从现有计划进入执行模式 |
| `/plan-work <description>` | 一体化流程（推荐） |

### 复杂度预算

| 级别 | 时间预算 | Token 预算 | 适用场景 |
|------|----------|------------|----------|
| `quick` | 5分钟 | 20,000 | 简单修改、单文件改动 |
| `standard` | 20分钟 | 50,000 | 常规任务、多文件改动 |
| `deep` | 60分钟 | 150,000 | 复杂重构、架构级改动 |

### 验证类型

| 类型 | 说明 |
|------|------|
| `syntax` | 语法检查（括号、引号） |
| `logic` | 逻辑检查（TODO、console.log） |
| `integration` | 综合检查（语法 + 逻辑） |

---

## 状态文件 (status.json)

每个计划目录下自动生成 `status.json`，记录结构化状态：

```json
{
  "version": "1.0",
  "planName": "add-dark-mode",
  "status": "executing",
  "complexity": "standard",
  "budget": {
    "maxMinutes": 20,
    "elapsedMinutes": 5,
    "maxTokens": 50000,
    "usedTokens": 15000
  },
  "tasks": {
    "total": 8,
    "completed": 3,
    "failed": 0,
    "skipped": 0
  },
  "validation": {
    "lastValidatedAt": "2026-05-27T10:00:00Z",
    "passCount": 3,
    "failCount": 0,
    "autoValidate": true
  }
}
```

---

## 版本历史

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-27 | 2.0.0 | **Plan-Work 一体化流程**：新增 start_work/pause_work/resume_work/validate_task 工具，新增 /work 和 /plan-work 命令 |
| 2026-05-26 | 1.1.0 | 新增 `/plan` 命令 |
| 2026-05-26 | 1.0.0 | 初始适配，含三个工具 + OpenSpec 格式支持 |
