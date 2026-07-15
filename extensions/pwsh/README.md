# pwsh

> 适配自 Claude Code 的 `PowerShellTool`
> 为 pi 提供原生 PowerShell 命令执行能力，支持 Windows PowerShell 5.1 和跨平台 PowerShell 7+

---

## 文件结构

```
~/.pi/agent/extensions/pwsh/
├── index.ts        # 主逻辑：PowerShell 检测、执行、截断、渲染
└── README.md       # 本文档
```

---

## 功能对比

| 特性 | Claude Code PowerShellTool | pi pwsh 移植版 |
|------|:---:|:---:|
| PowerShell 命令执行 | ✅ | ✅ |
| 版本检测 (5.1 vs 7+) | ✅ | ✅ |
| 版本差异 prompt 指导 | ✅ | ✅ |
| 输出截断 (2000行/50KB) | ✅ | ✅ |
| 超时支持 | ✅ ms | ✅ s |
| 取消信号 (AbortSignal) | ✅ | ✅ |
| 实时输出更新 | ✅ | ✅ |
| 大输出持久化到临时文件 | ✅ | ✅ |
| 退出码语义解释 (grep/robocopy) | ✅ | ✅ |
| PowerShell 语法 prompt 指导 | ✅ | ✅ |
| 独立工具 vs 专用工具使用指导 | ✅ | ✅ |
| Git 操作安全提示 | ✅ | ✅ |
| 睡眠命令检测和阻止 | ✅ | ❌ (简化，仅 prompt 提醒) |
| 只读命令自动批准 (CMDlet 白名单) | ✅ | ❌ (需 PowerShell 解析器) |
| 参数级安全验证 (argLeaksValue) | ✅ | ❌ (需 PS AST 解析器) |
| 后台任务 (run_in_background) | ✅ | ❌ (pi 无任务子系统) |
| 沙箱隔离 (bwrap) | ✅ | ❌ (pi 无沙箱基础设施) |
| 进度报告 (onProgress) | ✅ | ❌ (pi API 限制) |
| 搜索/读取命令 UI 分类 | ✅ | ❌ (简化实现) |
| 图片输出检测和压缩 | ✅ | ❌ (需 sharp) |
| 跨平台 (Linux/macOS pwsh) | ✅ | ✅ |
| 破坏性命令警告 | ✅ | ❌ (简化，仅 prompt 提醒) |

### 已适配核心功能
| 功能 | 说明 |
|------|------|
| PowerShell 执行 | 自动检测 pwsh/PowerShell 路径，支持跨平台 |
| 版本感知 prompt | 根据检测到的版本动态生成语法指导（5.1 禁用 &&，7+ 推荐用） |
| 退出码语义 | grep/findstr（1=无匹配不算错），robocopy（0-7=成功） |
| 输出管理 | 截断 + 临时文件，与 bash 工具行为一致 |

### 未适配
| 功能 | 原因 |
|------|------|
| 只读命令自动批准 | 依赖 PowerShell AST 解析器（`powershell/parser.ts`，数百行代码） |
| 参数级安全验证 | 同上，需要解析器才能区分 StringConstant/Variable/Hashtable 等元素类型 |
| 后台任务 | pi 没有 LocalShellTask 子系统，无任务管理队列 |
| 沙箱 | pi 没有 SandboxManager |
| 图片输出处理 | 依赖 sharp，pi 扩展不便引入原生二进制依赖 |
| 睡眠命令阻止 | 是 validateInput 功能，pi 的 ToolDefinition 不支持 validateInput |

---

## 工作流

```
LLM 调用 pwsh
    │
    ├─ 1. detectPwsh() — 检测 PowerShell 路径和版本（首次调用，结果缓存）
    │      ├─ pwsh (PowerShell 7+, 跨平台)
    │      └─ powershell.exe (Windows PowerShell 5.1)
    │
    ├─ 2. spawn -NoProfile -NonInteractive -Command "<script>"
    │      ├─ 设置 UTF-8 编码输出
    │      └─ 流式读取 stdout/stderr
    │
    ├─ 3. 输出累积 + 节流更新 (100ms)
    │      ├─ 超过 50KB/2000行 → 切换为临时文件模式
    │      └─ 实时 onUpdate 刷新 TUI
    │
    ├─ 4. 完成/超时/取消
    │      ├─ truncateTail → 取尾部 2000行/50KB
    │      ├─ interpretExitCode → grep/robocopy 语义映射
    │      └─ 临时文件路径写入 details.fullOutputPath
    │
    └─ 5. 返回 result → LLM + TUI 渲染
```

---

## 使用

```bash
# 加载扩展
pi -e ~/.pi/agent/extensions/pwsh/

# 或在 settings.json 中配置永久加载
```

加载后，LLM 可以看到 `pwsh` 工具并调用它执行 PowerShell 命令。

### 示例调用

```
工具: pwsh
参数:
  command: "Get-ChildItem . -Name | Select-Object -First 10"
  description: "List first 10 files in current directory"
```

---

## 版本历史
| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-26 | 1.0.0 | 初始适配，核心执行 + 版本检测 + 退出码语义 + prompt 指导 |
