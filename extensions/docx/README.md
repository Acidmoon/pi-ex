# docx

> 完整的 Word 文档 (.docx) 读取、创建、编辑工具集
> 零外部依赖——Python 内置 zipfile + xml.etree 实现

---

## 文件结构

```
~/.pi/agent/extensions/docx/
├── index.ts                  # 入口，注册 4 个工具
├── utils.ts                  # Python 脚本调用封装
├── scripts/
│   ├── docx_read.py          # 提取文本（text/markdown）
│   ├── docx_unpack.py        # 解压为 XML 目录（供 AI 编辑）
│   └── docx_pack.py          # 打包 XML 目录回 .docx
└── README.md                 # 文档
```

---

## 功能对比

| 特性 | Claude Code docx skill | pi 移植版 |
|------|:---:|:---:|
| 读取文档（文本提取） | ✅ pandoc | ✅ Python zipfile+XML |
| 读取文档（markdown 输出） | ✅ pandoc | ✅ Python zipfile+XML |
| 读取表格 | ✅ | ✅ markdown 表格 |
| 读取页眉/页脚 | ✅ | ✅ |
| 读取列表 | ✅ | ✅ 编号/项目符号 |
| 跟踪更改文本 | ✅ | ✅ `--include-del-text` |
| 解压为 XML | ✅ unpack.py | ✅ docx_unpack |
| 打包 XML 回 docx | ✅ pack.py | ✅ docx_pack |
| XML 验证+自动修复 | ✅ validate.py | ✅ docx_pack 内置验证 |
| 创建新文档 (docx-js) | ✅ | ✅ docx_create (JS 模板) |
| 创建新文档 (零依赖) | ❌ | ✅ docx_create (Python 模板) |
| 编辑跟踪更改 | ✅ 底层 XML | ✅ 底层 XML |
| 添加评论 | ✅ comment.py | ✅ 底层 XML |
| 文档转图片 | ✅ soffice+pdftoppm | ❌ 需 LibreOffice+poppler |
| 接受所有修订 | ✅ accept_changes.py | ❌ 需 LibreOffice |

### 未适配

| 功能 | 原因 |
|------|------|
| 文档转图片 (soffice + pdftoppm) | 需 LibreOffice + Poppler，体积大 |
| 一键接受修订 (accept_changes.py) | 需 LibreOffice |
| .doc 转 .docx | 需 LibreOffice |

---

## 工作流

```
┌────────────────┐
│  docx_read     │  → 读取文档内容 → markdown/文本
│  (读取文档)     │     AI 理解文档结构和内容
└───────┬────────┘
        │
        ▼
┌────────────────┐
│  docx_unpack   │  → 解压 ZIP → XML 目录
│  (解压编辑)     │     pretty-print 所有 XML
└───────┬────────┘
        │
        ▼
┌────────────────┐
│  AI 编辑 XML   │  → 用 read/edit 修改 XML
│  (修改内容)     │     word/document.xml 是主要内容
└───────┬────────┘
        │
        ▼
┌────────────────┐
│  docx_pack     │  → 打包 XML → .docx
│  (打包保存)     │     自动验证必需文件
└───────┬────────┘
        │
        ▼
┌────────────────┐
│  docx_read     │  → 验证输出内容正确
│  (最终检查)     │
└────────────────┘
```

### 创建新文档

```
┌────────────────┐
│  docx_create   │  → 提供 JS/Python 模板
│  (创建文档)     │     AI 填写内容后运行脚本
└───────┬────────┘
        │
   ┌────┴────┐
   ▼         ▼
 JS 方式   Python 方式
(docx-js)  (纯内置)
   丰富     简单
```

---

## 使用

```bash
pi -e ~/.pi/agent/extensions/docx/
```

### 读取文档

```
👤 请帮我看看这个 Word 文档的内容
🤖 [docx_read path="report.docx" format="markdown"]
   # Annual Report
   Revenue grew 15% year-over-year...
   | Quarter | Revenue | Growth |
   |---------|---------|--------|
   ...
```

### 编辑文档

```
👤 把这个文档里所有的 "2024" 改成 "2025"
🤖 [docx_unpack path="report.docx"]
   [read word/document.xml]  查看内容
   [edit word/document.xml]   替换所有 2024 → 2025
   [docx_pack dir="unpacked/" output="report_2025.docx"]
   [docx_read path="report_2025.docx"]  检查结果
```

### 创建文档

```
👤 帮我生成一份月度报告 Word 文档
🤖 [docx_create output_path="monthly_report.docx"]
   提供 JS/Python 模板 → AI 写脚本 → 运行生成
```

---

## 依赖

| 依赖 | 需要？ | 用途 | 安装命令 |
|------|:---:|------|------|
| Python 3 | ✅ 必需 | zipfile + xml.etree（内置） | 系统自带 |
| PyPDF2 | ✅ PDF 读取 | pdf_read.py 脚本 | `pip install PyPDF2` |
| docx-js | 可选 | 创建复杂文档（表格/TOC/图片） | `npm install -g docx` |

### 一键安装

```bash
pip install PyPDF2        # PDF 支持
npm install -g docx       # 可选：创建复杂 Word 文档
```

---

## 读取文档（集成在 read 工具中）

无需调用 `docx_read`——直接用 `read`：

| 格式 | read 支持 | 依赖 |
|------|:---:|------|
| .docx | ✅ 自动提取 markdown | Python 3（内置） |
| .pdf | ✅ 自动提取文本 | `pip install PyPDF2` |

---

## 版本历史

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-05-26 | 1.1.0 | 合并为 docx_edit 单工具；读取集成到 read |
| 2026-05-26 | 1.0.0 | 初始适配，含 docx_read/unpack/pack/create 四个工具 |
