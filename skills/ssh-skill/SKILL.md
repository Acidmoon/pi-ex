---
name: ssh-skill
description: SSH连接远程服务器并执行命令/传输文件。当用户提到"部署到服务器"、"SSH连接"、"上传文件到服务器"、"服务器上执行命令"、或需要操作远程 Linux 服务器时触发。适用于 Docker 部署、文件传输、服务器配置等场景。
metadata:
  type: skill
---

# SSH 远程服务器操作

本 skill 适用于通过 SSH 连接到远程 Linux 服务器（宝塔面板）并执行部署操作。

---

## 速查清单（每次必读）

- [ ] 先写下本次用户授权的**服务器、项目、目录、服务、动作**，只在这个范围内操作
- [ ] 范围不清时只做只读探查；任何写入、重启、删除、迁移、开放端口都先问用户
- [ ] 操作前确认当前目录、目标容器/服务名、compose 文件和数据卷，禁止凭记忆跨项目执行
- [ ] 用 `python` 而非 `python3`（Windows Git Bash 下 `python3` 是 Microsoft Store 空壳）
- [ ] 临时文件路径用本项目目录或用户指定目录，不用全局 `/tmp/`
- [ ] ⚠️ **上传期间不要停 Docker**——`docker compose down` 会拆除网络接口，导致 SSH 瞬间断开
- [ ] ⚠️ **不要批量建立 SSH 连接**——UFW 会检测为 flood 并限流，导致后续全部超时
- [ ] 部署顺序：**先上传（容器运行中）→ 只停目标服务 → 替换 → 启动目标服务 → 验证**
- [ ] 所有 SSH 脚本开头加 `sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')`
- [ ] 上传完成后双验证：`curl` API + 前端 HTTP 状态码
- [ ] 生产热修复先确认源码目录、compose 文件、容器挂载和数据卷；不要用本地旧代码覆盖线上新功能
- [ ] 远端改代码优先走 `git apply --check -` → `git apply -`，再 `docker compose up -d --build`

---

## 授权边界协议（先判范围，再动手）

本 skill 的第一目标是完成用户明确要求的服务器任务，第二目标是避免越界影响同一台服务器上的其他项目、容器、数据和网络配置。

### 1. 建立本次授权范围

每次连接前先把用户请求规约成 5 个字段：

| 字段 | 必须确认的内容 | 例子 |
|---|---|---|
| 服务器 | 哪台主机或哪个 `docs/fwq.txt` | `docs/fwq.txt` 第一行主机 |
| 项目 | 本次要处理的项目名 | `ourmemory` / `d2api-test` |
| 路径 | 允许读写的远端目录 | `/opt/ourmemory` |
| 服务 | 允许操作的容器、compose service、端口 | `ourmemory` / `d2api-test` |
| 动作 | 用户要求的具体动作 | 上传、重启目标服务、查日志、修某个 bug |

如果任一字段缺失：
- 允许执行只读命令定位事实，例如 `pwd`、`ls`、`docker ps`、`docker inspect 目标容器`、`git status --short`、`curl -I`。
- 不允许写文件、删文件、重启服务、改配置、执行迁移或安装软件。
- 定位后把事实和拟执行动作发给用户确认。

### 2. 执行前 STOP 检查点

🔴 CHECKPOINT · 以下动作执行前必须获得用户明确同意，除非用户当前消息已经逐项点名授权：

- 生产环境部署、生产容器重启、生产数据库迁移或数据修正。
- `rm`、`mv` 覆盖、`truncate`、清缓存、清库、重扫媒体库、批量 SQL 更新。
- `docker compose down`、不带 service 名的 `docker compose up/down/restart`、`docker system prune`。
- 修改 Nginx、UFW、防火墙、系统服务、SSH 配置、计划任务、证书。
- 安装或升级系统包、数据库、Docker、语言运行时。
- 读取、复制或输出与任务无关的 secret、环境变量、密钥、用户数据。
- 操作授权项目目录之外的文件、容器、volume、网络或端口。

用户只说“看看”“查一下”“连接服务器”时，授权范围是只读诊断，不包含修复、部署或重启。

### 3. 最小操作原则

- 命令必须绑定目标目录或目标服务：使用 `cd /opt/project && docker compose up -d service`，不要在未知目录运行 compose。
- Docker 操作默认带 service 名；只有用户明确要求整组服务时才操作整个 compose project。
- 文件写入只落在授权目录；临时包放 `/opt/project/.codex-deploy/` 这类项目私有目录。
- 数据库只做带条件的定向查询或更新；更新前先查询命中行，更新后输出影响行数。
- 日志只读取目标服务必要行数，默认 `--tail 80` 以内；不要导出整库、整日志目录或无关用户数据。
- 命令输出含 secret 时只用于判断，不在最终回复里复述原值。

### 4. 越界处理

如果执行中发现需要越过授权范围：

| 触发条件 | 允许动作 | 必须停止的动作 |
|---|---|---|
| 目标服务名不确定 | 只读列出候选容器/compose | 重启、停止、删除任何容器 |
| 目标目录和线上目录不一致 | 只读检查 `git status`、挂载、日志 | 用本地文件覆盖线上目录 |
| 需要改其它项目配置 | 说明依赖关系和影响面 | 直接修改其它项目 |
| 需要清理磁盘空间 | 只读统计占用 | 删除缓存、日志、镜像、volume |
| 上传或 SSH 反复失败 | 停止重试，给用户本地文件、目标路径、大小、SHA256 | 继续 flood 式建连或半部署 |

---

## 前提

- 服务器信息存储在 `docs/fwq.txt`：第一行 IP，第二行密码
- 本地开发环境为 **Windows**
- 使用 **Python + paramiko**（`sshpass` 和 `expect` 在 Windows 上不可用）
- Go 后端需交叉编译：`CGO_ENABLED=0 GOOS=linux GOARCH=amd64`
- 服务器上**不允许编译**，只跑成品

---

## Windows Python 环境

Git Bash 下 `python3` 指向 Microsoft Store 空壳。必须用 `python`：

```bash
pip install paramiko -q
python -c "import paramiko; print('OK')"
```

---

## ⭐ 实战验证的连接模式

经过多次部署验证：简单的单次连接 + keepalive 是最可靠的。**不要用重试循环**——批量建连会被 UFW 当作 flood 限流，导致后续所有连接超时。

```python
import paramiko, sys, io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

# 读取服务器信息
with open("docs/fwq.txt", "r") as f:
    lines = f.read().strip().split("\n")
HOST = lines[0].strip()
PASS = lines[1].strip()

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username="root", password=PASS, timeout=15, banner_timeout=10)
transport = ssh.get_transport()
transport.set_keepalive(30)  # 每 30 秒保活

def run(cmd, t=15):
    """执行命令，返回 stdout + stderr"""
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=t)
    out = stdout.read().decode().strip()
    err = stderr.read().decode().strip()
    result = out
    if err:
        result += "\n" + err
    return result.strip()
```

---

## 文件上传（核心）

### 大文件（>1MB，如 Go 二进制）：单通道 base64 传输

**只在上传期间保持容器运行**。容器停了网络会断。

```python
import base64

def upload_binary(local_path, remote_path, remote_workdir="/opt/ourmemory/.codex-deploy"):
    """上传二进制文件（单通道 base64，100KB 分块）"""
    with open(local_path, "rb") as f:
        data = f.read()
    b64 = base64.b64encode(data).decode()
    print(f"  base64: {len(b64)} 字符 ({len(data)/1024/1024:.1f}MB)")

    run(f"mkdir -p {remote_workdir}")
    remote_b64 = f"{remote_workdir}/upload.b64"

    t = ssh.get_transport()
    ch = t.open_session()
    ch.exec_command(f"cat > {remote_b64}")

    sent = 0
    while sent < len(b64):
        n = ch.send(b64[sent:sent + 100000])
        sent += n
        if sent % (100000 * 10) == 0 or sent >= len(b64):
            print(f"  {sent * 100 // len(b64)}%")

    ch.shutdown_write()
    ch.recv_exit_status()
    ch.close()

    run(f"base64 -d < {remote_b64} > {remote_path} && chmod +x {remote_path} && rm {remote_b64}")
```

### 小文件（<3MB，如前端 tar）：分块 stdin 上传

当服务器 SSH 不稳定时，把文件分成 2-4 块，每块独立连接用 `exec_command` stdin 写入，追加到同一文件。

```python
def upload_chunked_tar(local_dir, remote_dir, remote_workdir="/opt/ourmemory/.codex-deploy", chunks=4):
    """分块上传目录（独立 SSH 连接，每块单独重试）"""
    import tarfile, os

    # 1. 打包
    tar_path = os.path.join(os.getcwd(), "tmp_deploy.tar")
    with tarfile.open(tar_path, "w") as tar:
        for root, dirs, files in os.walk(local_dir):
            for f in files:
                full = os.path.join(root, f)
                tar.add(full, os.path.relpath(full, local_dir))

    with open(tar_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode()
    os.unlink(tar_path)

    # 2. 分块
    cs = len(b64) // chunks + 1
    pieces = [b64[i:i+cs] for i in range(0, len(b64), cs)]
    remote_b64 = f"{remote_workdir}/upload.tar.b64"
    remote_tar = f"{remote_workdir}/upload.tar"

    # 3. 准备项目私有临时目录并清空本次上传文件
    s = paramiko.SSHClient()
    s.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    s.connect(HOST, username="root", password=PASS, timeout=10)
    s.exec_command(f"mkdir -p {remote_workdir} && rm -f {remote_b64} {remote_tar}", timeout=10)
    s.close()

    # 4. 逐块上传（每块最多重试 8 次，间隔递增）
    for i, chunk in enumerate(pieces):
        ok = False
        for retry in range(8):
            try:
                s = paramiko.SSHClient()
                s.set_missing_host_key_policy(paramiko.AutoAddPolicy())
                s.connect(HOST, username="root", password=PASS, timeout=30)
                stdin, stdout, stderr = s.exec_command(f"cat >> {remote_b64}", timeout=45)
                # 小批量写入，避免一次写太多导致断开
                for j in range(0, len(chunk), 50000):
                    stdin.write(chunk[j:j+50000])
                stdin.channel.shutdown_write()
                stdout.read()
                s.close()
                ok = True
                break
            except Exception:
                time.sleep(4 + retry * 2)
        if not ok:
            raise Exception(f"块 {i+1} 上传失败")
        print(f"  块 {i+1}/{len(pieces)} OK")
        time.sleep(2)  # 避免触发 UFW 限流

    # 5. 解压
    s = paramiko.SSHClient()
    s.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    s.connect(HOST, username="root", password=PASS, timeout=15)
    stdin, stdout, stderr = s.exec_command(
        f"base64 -d < {remote_b64} > {remote_tar} && "
        f"mkdir -p {remote_dir} && "
        f"tar -xf {remote_tar} -C {remote_dir} && "
        f"rm {remote_b64} {remote_tar}",
        timeout=30
    )
    print(stdout.read().decode().strip())
    s.close()
```

### Nginx 配置文件写入

含 `$host` 等变量时不能用 SFTP，必须 base64：

```python
b64 = base64.b64encode(content.encode()).decode()
run(f"echo {b64} | base64 -d > {remote_path}")
```

---

## ⭐ 标准部署流程（经过多轮实战验证）

本流程只适用于用户已经授权的目标项目。示例里的路径、服务名和域名必须替换成本次授权范围；没有确认时先只读探查。

### 0. 本地编译

```bash
# Go 后端
cd backend && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o ourmemory-server ./cmd/server

# 前端
cd frontend && npm run build
```

### 1. 连接 + 状态检查

```python
import paramiko, sys, io, base64, os, tarfile, time
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

with open("docs/fwq.txt", "r") as f:
    lines = f.read().strip().split("\n")
HOST = lines[0].strip()
PASS = lines[1].strip()

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username="root", password=PASS, timeout=15, banner_timeout=10)
transport = ssh.get_transport()
transport.set_keepalive(30)

def run(cmd, t=15):
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=t)
    out = stdout.read().decode().strip()
    err = stderr.read().decode().strip()
    return (out + "\n" + err).strip()

print("=== 部署前检查 ===")
print(run("docker ps --filter name=ourmemory --format '{{.Names}}: {{.Status}}'"))
print(run("cd /opt/ourmemory && pwd && docker compose ps ourmemory"))
```

### 2. ⚠️ 先上传（容器运行中，SSH 稳定）

```python
# 上传二进制
print("\n=== 上传 Go 后端 ===")
upload_binary("backend/ourmemory-server", "/opt/ourmemory/ourmemory-server")

# 上传前端
print("\n=== 上传前端 ===")
upload_chunked_tar("frontend/out", "/www/wwwroot/memory.waterhill.cyou", chunks=4)
```

### 3. 停容器 + 替换 + 启动（快速操作）

```python
print("\n=== 重启容器 ===")
# 如果需要删库重扫：
# 这些是破坏性动作，只有用户明确要求时才执行。
# run("rm -f /opt/ourmemory/data/ourmemory.db")
# run("rm -rf /opt/ourmemory/cache/thumbnails/* /opt/ourmemory/cache/videos/* /opt/ourmemory/cache/hls/*")

print(run("cd /opt/ourmemory && docker compose stop -t 3 ourmemory"))
print(run("cd /opt/ourmemory && docker compose up -d ourmemory"))
time.sleep(6)
```

### 4. 重载 Nginx + 验证

```python
print("\n=== Nginx ===")
print(run("kill -HUP $(cat /www/server/nginx/logs/nginx.pid 2>/dev/null)"))

time.sleep(2)
print("\n=== 验证 ===")
print("容器:", run("docker ps --filter name=ourmemory --format '{{.Names}}: {{.Status}}'"))
print("API:", run("curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8088/api/health"))
print("前端:", run("curl -s -o /dev/null -w '%{http_code}' https://memory.waterhill.cyou/"))
print("日志:", run("docker logs ourmemory --tail 8"))
```

---

## ⭐ 生产热修复 + Docker 重建流程

适用于线上项目已经运行在 Docker 中，但需要直接在服务器源码里修 bug、重建容器、修正少量数据并验证的场景。目标是保持单 SSH 会话、少建连、可回滚、验证充分。

### 1. 先确认线上实际状态

不要假设本地仓库就是线上代码。先查目标容器、源码目录、compose 文件、挂载和最近日志；如果命令会枚举整机，只输出候选路径，不做写入：

```python
print(run("docker ps --format '{{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}' | grep -E '项目名|容器名'"))
print(run("find /opt /root /www/wwwroot -maxdepth 4 \\( -name docker-compose.yml -o -name compose.yml -o -name app.py \\) 2>/dev/null | grep -E 'blog|waterhill|项目名' | head -50", 45))
print(run("docker inspect 容器名 --format '{{json .Mounts}}'"))
print(run("cd /root/blog && git status --short && git log -1 --oneline --decorate || true"))
print(run("docker logs 容器名 --tail 80"))
```

注意：`docker inspect` 可能包含环境变量和密钥。可以用于定位问题，但最终回复用户时不要复述敏感值。

### 2. 读取线上事实再下结论

优先确认“数据已经错了”还是“渲染/路由错了”。例如 Flask 博客：

```python
print(run("docker exec waterhill-blog sh -lc 'python - <<\"PY\"\nimport sqlite3, config, os\nprint(config.DATABASE, os.path.exists(config.DATABASE))\nconn=sqlite3.connect(config.DATABASE); conn.row_factory=sqlite3.Row\nfor r in conn.execute(\"SELECT id, slug, title, published, word_count, updated_at FROM articles ORDER BY updated_at DESC LIMIT 10\"):\n    print(dict(r))\nPY'"))
print(run("docker exec waterhill-blog sh -lc 'find /app/data -maxdepth 3 -type f -printf \"%TY-%Tm-%Td %TH:%TM %s %p\\n\" | sort | tail -40'"))
```

如果要检查某个文件是否真有内容，用 `od` 或 `python repr` 看原始字符，不要只看页面表现：

```python
print(run("docker exec waterhill-blog sh -lc 'p=/app/data/articles/文章.md; ls -l \"$p\"; od -An -tx1 -tc \"$p\"'"))
```

### 3. 用 patch 改远端源码

远端热修复不要用 `cat > file` 整文件覆盖。推荐从本地脚本生成 unified diff，通过 stdin 交给远端 `git apply`：

```python
patch = """diff --git a/path/file.py b/path/file.py
--- a/path/file.py
+++ b/path/file.py
@@ ...
"""

for label, cmd in [
    ("check", "cd /root/blog && git apply --check -"),
    ("apply", "cd /root/blog && git apply -"),
]:
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=30)
    stdin.write(patch)
    stdin.channel.shutdown_write()
    out = stdout.read().decode("utf-8", "replace").strip()
    err = stderr.read().decode("utf-8", "replace").strip()
    rc = stdout.channel.recv_exit_status()
    print(label, rc, out, err)
    if rc != 0:
        raise RuntimeError(f"{label} failed")

print(run("cd /root/blog && git diff --stat && git diff -- path/file.py | sed -n '1,220p'"))
```

如果手写 patch 容易坏，先用 SFTP 读取远端当前文件，在本地用 `difflib.unified_diff()` 生成 patch，再走同样的 `git apply --check -` / `git apply -`。

### 4. 重建容器，不先 `down`

对这种源码级热修复，直接让 compose 构建并原地重建容器：

```python
print(run("cd /root/blog && docker compose up -d --build", 300))
time.sleep(5)
print(run("docker ps --filter name=waterhill-blog --format '{{.Names}}\t{{.Status}}\t{{.Ports}}'"))
```

宿主机可能没有 `python` 命令；Python 项目的语法检查优先放进容器里跑：

```python
print(run("docker exec waterhill-blog python -m py_compile services/articles.py routes/admin.py", 30))
```

### 5. 小数据修正只做定向 SQL

只修已确认的坏数据，带条件，输出影响行数和关键记录：

```python
cmd = """docker exec waterhill-blog sh -lc 'python - <<"PY"
import sqlite3, config
conn = sqlite3.connect(config.DATABASE)
cur = conn.execute("UPDATE articles SET cover_image=substr(cover_image, 9) WHERE cover_image LIKE '/static/%'")
conn.commit()
print("updated", cur.rowcount)
for row in conn.execute("SELECT slug, cover_image FROM articles ORDER BY id DESC LIMIT 3"):
    print(row)
PY'"""
print(run(cmd, 30))
```

不要批量清库、重扫或改无关业务表，除非用户明确要求。

### 6. 验证 HTTP、日志和关键防线

用内网地址和公网域名各验证一遍。验证要覆盖“页面 200”“资源 200”“坏路径消失”“关键服务防线生效”：

```python
check = r"""
set -e
slug='文章slug的URL编码'
printf 'home:%s\n' "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8082/)"
printf 'article:%s\n' "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8082/article/$slug)"
printf 'asset:%s\n' "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8082/static/images/file.jpg)"
html="$(curl -s http://127.0.0.1:8082/article/$slug)"
printf 'good_refs:%s\n' "$(printf '%s' "$html" | grep -o '/static/images/file.jpg' | wc -l)"
printf 'bad_refs:%s\n' "$(printf '%s' "$html" | grep -o '/static/static/images/file.jpg' | wc -l)"
"""
print(run("bash -lc " + shlex.quote(check), 60))
print(run("bash -lc " + shlex.quote("curl -k -s -o /dev/null -w 'domain:%{http_code}\\n' https://blog.waterhill.cyou/"), 60))
print(run("docker logs waterhill-blog --tail 30"))
```

如果验证业务函数需要 Flask app context，用容器内 Python：

```python
print(run("docker exec waterhill-blog sh -lc 'python - <<\"PY\"\nfrom app import app\nfrom services.articles import publish_article\nwith app.app_context():\n    try:\n        publish_article(\"slug\")\n    except Exception as exc:\n        print(type(exc).__name__, str(exc))\nPY'"))
```

### 7. 交付时说明代码位置和风险

最终回复用户时说明：
- 根因：区分数据损坏、前端提交问题、模板路径问题、反代问题。
- 已改：列出改了哪些远端文件和是否重建容器。
- 验证：给出 HTTP 状态、资源状态、坏路径是否消失、日志是否正常。
- 残留：例如正文文件本身已被覆盖，服务器无法恢复；或者服务器源码已 dirty，需要后续合并回主仓库。

---

## 关键避坑指南

| 坑 | 症状 | 根因 | 正确做法 |
|----|------|------|---------|
| **上传时停容器** | SSH 连接瞬间断开 (10054) | `docker compose down` 拆除网络接口 | **先上传，再停容器** |
| **批量 SSH 重试** | 全部连接超时/拒绝 | UFW 检测到连接洪水，触发限流 | 单次连接，失败则等 30s 再试 |
| **大文件裸传** | Connection reset | 服务器/中间设备断开长连接 | 单通道 base64 分块（≤100KB） |
| **SFTP 传 Nginx 配置** | `$host` 等变量丢失 | SFTP 吞掉 `$` 符号 | `echo b64 \| base64 -d > file` |
| **Alpine 无 ffmpeg** | `exec: "ffmpeg": not found` | alpine:3.20 基础镜像不含 ffmpeg | `command: sh -c "apk add ffmpeg && /app/..."` |
| **用 `python3`** | `ModuleNotFoundError: paramiko` | Windows Store 空壳 Python | 铁律用 `python` |
| **发布热修复时用本地旧仓库覆盖** | 线上新功能消失或数据 schema 不匹配 | 本地和服务器源码不一致 | 先查线上 `git log/status`，必要时在远端源码上打 patch |
| **发布按钮只提交空表单** | 写完直接发布后正文还是旧草稿/空草稿 | 发布接口没有保存当前编辑表单 | 发布动作必须提交当前表单，服务端发布前再校验正文 |
| **静态资源路径重复拼接** | `/static/static/...` 404 | 数据库存了完整 `/static/...`，模板又 `url_for('static')` | 数据库存 `images/...`，读取和写入都做路径规范化 |

---

## 宝塔面板 Nginx

```bash
# 重载配置
kill -HUP $(cat /www/server/nginx/logs/nginx.pid)

# 检查语法
nginx -t
```

关键路径：
- vhost 配置：`/www/server/panel/vhost/nginx/`
- Web 根目录：`/www/wwwroot/`
- 站点日志：`/www/wwwlogs/`

### 标准 vhost 配置

```nginx
server {
    listen 80;
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate     /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location /api/ {
        proxy_pass http://127.0.0.1:8088;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        client_max_body_size 500M;
    }

    location / {
        root /www/wwwroot/your-domain.com;
        index index.html;
        try_files $uri $uri.html $uri/index.html /index.html;
    }

    access_log /www/wwwlogs/your-domain.com.log;
    error_log  /www/wwwlogs/your-domain.com.error.log;
}
```

---

## Docker 部署

### docker-compose.yml（生产模板）

```yaml
services:
  ourmemory:
    image: alpine:3.20
    container_name: ourmemory
    restart: unless-stopped
    ports:
      - "8088:8080"
    volumes:
      - /opt/ourmemory/ourmemory-server:/app/ourmemory-server:ro
      - /opt/ourmemory/media/images:/media/images
      - /opt/ourmemory/media/videos:/media/videos
      - /opt/ourmemory/data:/data
      - /opt/ourmemory/cache:/cache
    environment:
      - OURMEMORY_MEDIA_ROOT=/media
      - OURMEMORY_CACHE_DIR=/cache
      - OURMEMORY_DATABASE_PATH=/data/ourmemory.db
      - OURMEMORY_SERVER_PORT=8080
    command: sh -c "apk add --no-cache ffmpeg > /dev/null 2>&1 && /app/ourmemory-server"
```

### 常用命令

```python
run("cd /opt/ourmemory && docker compose stop -t 3 ourmemory")  # 只停止目标服务
run("cd /opt/ourmemory && docker compose up -d ourmemory")       # 只启动目标服务
run("docker ps --filter name=ourmemory")                         # 状态
run("docker logs ourmemory --tail 20")                           # 日志
```

---

## 重要提醒

1. **先上传再停容器**——这是最关键的教训，反着来 SSH 必断
2. **一次只建一个 SSH 连接**——不要用重试循环轰炸服务器
3. **服务器上不编译**——Go 和前端都在本地构建
4. **不动本项目之外的文件**——服务器运行着其他项目
5. **部署后必须双验证**——API + 前端都 200 才算成功
6. **认证失败不重试**——密码错了重试没用，直接检查 fwq.txt
7. **用户没授权就不改**——只读诊断可以先做，写入、重启、删除、迁移必须在授权范围内
