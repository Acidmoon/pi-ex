# web_fetch

> 适配自 Claude Code 的 `WebFetchTool`
> 为 pi 新增网页内容抓取工具

---

## 文件结构

```
web-fetch/
├── index.ts              # 主工具：注册 + HTTP 抓取 + 缓存
└── html-to-markdown.ts   # 内置 HTML→Markdown 转换器（零依赖）
```

---

## 功能对比

| 特性 | Claude Code WebFetchTool | pi web_fetch |
|------|:---:|:---:|
| 参数 schema | `zod` + `z.strictObject({ url, prompt })` | `TypeBox` + `Type.Object({ url, fetchInfo })` |
| HTML→Markdown | `turndown` npm 包 | 内置 `htmlToMarkdown()` — 零依赖 |
| URL 验证 | MAX_URL_LENGTH=2000，域名检查 | ✅ 相同 |
| http→https 升级 | ✅ | ✅ |
| 同域重定向 | 自动跟随（www 切换） | ✅ `isPermittedRedirect()` |
| 跨域重定向 | 返回 redirect 信息 | ✅ 相同 |
| 缓存 | `lru-cache` 15min / 50MB | `Map` 15min / 500 条目 |
| 内容截断 | 100K chars | ✅ MAX_CONTENT_LENGTH=100K |
| 响应大小限制 | 10MB | ✅ MAX_HTTP_CONTENT_LENGTH=10MB |
| 超时 | 60s | ✅ FETCH_TIMEOUT_MS=60_000 |
| 重定向深度限制 | 10 次 | ✅ MAX_REDIRECTS=10 |
| 取消支持 | `AbortController` | ✅ `AbortSignal` |
| 域名封锁检查 | api.anthropic.com 预检 | ❌ 跳过 |
| 权限弹出 | `checkPermissions()` | ❌ 跳过 |
| 二次模型总结 | Haiku 处理内容 | ❌ 跳过（直接返回给主 LLM） |
| UI 渲染 | React/Ink | `@earendil-works/pi-tui` Text |

### 未适配

| 功能 | 原因 |
|------|------|
| 域名封锁预检 | 依赖 Anthropic API |
| 权限询问弹窗 | pi 无内置权限系统 |
| Haiku 二次处理 | pi 无轻量模型调用机制 |
| 预批准域名列表 | pi 无权限系统基石 |

---

## 工作流

```
web_fetch(url, fetchInfo)
    │
    ├── 缓存命中? → 直接返回
    ├── URL 验证 → 无效则报错
    ├── http→https 升级
    ├── 同域重定向 → 自动跟随
    ├── 跨域重定向 → 返回 redirect 提示
    ├── htmlToMarkdown() 转换
    ├── 截断 100K chars
    ├── 存入缓存 (15min)
    └── 返回格式化结果
```

---

## 使用

```bash
# 加载
pi -e ~/.pi/agent/extensions/web-fetch

# 自动加载（已在 extensions 目录下）
pi
```

LLM 调用：

```json
web_fetch({
  "url": "https://docs.python.org/3/",
  "fetchInfo": "Summarize the new features"
})
```

---

## 版本历史

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-26 | 1.0.0 | 初始适配，零外部依赖 |
