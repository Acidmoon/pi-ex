# web_search

> 适配自 Claude Code 的 `WebSearchTool`
> 为 pi 新增网页搜索工具，使用 DuckDuckGo（免费、零 API key）

---

## 文件结构

```
web-search/
└── index.ts    # 搜索工具 + DuckDuckGo HTML 解析
```

---

## 功能对比

| 特性 | Claude Code WebSearchTool | pi web_search |
|------|:---:|:---:|
| 搜索后端 | Anthropic API 内置 | **DuckDuckGo** HTML |
| 免费使用 | ❌ 需 API key | ✅ 完全免费 |
| 域名过滤 | ✅ allowed/blocked_domains | ❌ DuckDuckGo 不支持 |
| 流式进度 | ✅ 多轮查询实时反馈 | ❌ 简化为一次性 |
| 多轮搜索 | ✅ 最多 8 次 | 单次 |
| 结果缓存 | ❌ | ✅ 5 分钟 |
| 来源引用要求 | ✅ 强制 | ✅ 强制 |
| 结果数量 | 动态 | 默认 8，可配 |

### 未适配

| 功能 | 原因 |
|------|------|
| Anthropic 内置搜索 | pi 没有 Anthropic API 工具协议 |
| 域名过滤 | DuckDuckGo 不支持 |
| 多轮搜索 | 单次查询已足够大多数场景 |

---

## 工作流

```
web_search(query, num)
    │
    ├── 缓存命中? → 直接返回
    ├── DuckDuckGo HTML 搜索
    │     └── https://html.duckduckgo.com/html/?q=...
    ├── 解析 HTML 提取结果
    │     ├── class="result__body"  → 结果容器
    │     ├── class="result__url"   → URL (从 uddg 参数解析)
    │     ├── class="result__a"     → 标题
    │     └── class="result__snippet" → 摘要
    ├── 截断到 num 条结果
    ├── 存入缓存 (5min)
    └── 返回格式化结果 + 来源引用要求
```

---

## 使用

```bash
pi -e ~/.pi/agent/extensions/web-search
# 或自动加载（已在 extensions 目录下）
pi
```

LLM 调用：

```json
web_search({
  "query": "Python 3.14 new features",
  "num": 5
})
```

---

## 版本历史

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-26 | 1.0.0 | 初始适配，DuckDuckGo 后端 |
