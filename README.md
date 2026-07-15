# pi-personal-config

我的个人 pi coding agent 配置包，包含自定义 extensions、skills、prompts 和配置文件。

## 安装

### 从 GitHub 安装

```bash
# 先推送到 GitHub，然后：
pi install git:github.com/<你的用户名>/pi-personal-config

# 或者本地路径测试：
pi install ./pi-personal-config
```

### 新设备一键配置

```bash
# 1. 安装 pi
npm install -g --ignore-scripts @earendil-works/pi-coding-agent

# 2. 安装此配置包
pi install git:github.com/<你的用户名>/pi-personal-config

# 3. 配置 API keys
# 编辑 ~/.pi/agent/auth.json 添加你的 API keys

# 4. 复制扩展配置
PKG="~/.pi/agent/git/github.com/<用户名>/pi-personal-config"
cp $PKG/config/footer.json ~/.pi/agent/footer.json
cp -r $PKG/config/extensions/* ~/.pi/agent/extensions/
```

## 包含内容

### Extensions（6 个自定义工具）

| 扩展 | 说明 |
|------|------|
| `delete-guard` | 文件删除护栏 - 智能审核 rm/del 命令，支持子代理审核 |
| `docx` | .docx 文档编辑 - 解包/编辑/打包 Word 文档 |
| `pwsh` | PowerShell 工具 - Windows 终端命令执行 |
| `plan-mode` | 计划模式 - enter/exit/mark_task/start_work 完整工作流 |
| `web-fetch` | URL 抓取 - HTML→markdown，支持 GitHub/PDF |
| `web-search` | 双引擎搜索 - DuckDuckGo + Exa MCP |

### Skills（54 个专业技能）

覆盖设计、文档、搜索、研究、自动化等领域。

### Prompts

- `SYSTEM.md` — 自定义系统提示（中文思维链、工具使用指南）

### 自动安装的 NPM 依赖

| 包 | 用途 |
|----|------|
| `pi-subagents` | 子代理框架 |
| `pi-powerline-footer` | Footer 美化显示 |
| `@juicesharp/rpiv-ask-user-question` | ask_user_question 工具 |
| `pi-rtk-optimizer` | RTK 令牌优化 |
| `pi-tool-display` | 工具输出美化 |

## 手动配置

### settings.json

在 `~/.pi/agent/settings.json` 中添加：

```json
{
  "defaultProvider": "deepseek",
  "defaultModel": "deepseek-v4-pro",
  "defaultThinkingLevel": "high",
  "theme": "dark"
}
```

### 扩展配置

`config/extensions/` 下的配置文件是你在旧设备上调优好的设置，复制到对应位置即可生效：

| 配置 | 路径 |
|------|------|
| RTK 优化器 | `config/extensions/pi-rtk-optimizer/config.json` |
| 工具显示 | `config/extensions/pi-tool-display/config.json` |
| Footer 样式 | `config/footer.json` |

```bash
PKG=~/.pi/agent/git/github.com/<用户名>/pi-personal-config
cp $PKG/config/footer.json ~/.pi/agent/footer.json
cp -r $PKG/config/extensions/* ~/.pi/agent/extensions/
```

## 更新

```bash
pi update --extensions
# 或重新安装以更新到新 ref
pi install git:github.com/<你的用户名>/pi-personal-config@latest
```
