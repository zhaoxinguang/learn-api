# learn-api (TrackFlow)

一个带用户隔离的**个人项目进度管理与 Todo 全栈应用**：包含项目进度里程碑（`/projects`、`/projects/{id}/logs`）、关联待办（`/todos`、`/todos/cursor`）、注册/登录与双 Token 无感续期、Redis 限流/防爆破、全链路异步化、JSON 结构化日志 + Request-ID、Prometheus/Grafana 看板、Vue 3 + Vite + Tailwind 前端与完整 CI 护栏。

## 技术栈

| 技术 | 作用 |
|---|---|
| FastAPI | 原生支持异步，处理数据库查询等耗时操作时会让出控制权 |
| Uvicorn | ASGI 服务器，Docker 默认配合 2 个 Worker 与全链路异步 I/O 运行 |
| SQLAlchemy | 异步 ORM（`AsyncSession` + 2.0 `select()` 语法），换数据库只需改连接 URL |
| PostgreSQL | 生产级关系数据库（`psycopg` v3 原生异步）；单测使用 `aiosqlite` 保持零依赖快速运行 |
| Redis | 异步客户端（`redis.asyncio`），存 JWT 黑白名单、Refresh 轮换与按 IP/账号限流 |
| Pydantic | 参数/数据格式校验，省去手动判断 |
| PyJWT | 服务端无状态鉴权，客户端每次请求携带 Bearer token |
| pwdlib | 密码哈希（Argon2），不存明文 |
| Alembic | 数据库表版本管理，负责表结构变更与回退 |
| Docker | 镜像化运行，启动时自动执行迁移 |
| Nginx | 反向代理 + 托管 Vue 3 静态前端（`/api/` 反代后端、`/` 托管 SPA、开启 `gzip`、隐藏版本号、拦截 `/metrics`） |
| Vue 3 + Vite + Tailwind | 轻量全栈前端（`frontend/`），支持项目进度时间线、进度趋势图、关联待办与双 Token 无感刷新 |
| GitHub Actions | CI：后端 `ruff` + `mypy` + 真库 PG/Redis 集成测试与迁移校验 + 前端 `vue-tsc` & `vite build` |

## 环境要求

- Python 3.13+
- Docker（可选，用于容器运行；macOS 可用 OrbStack）

## 本地启动（macOS / Linux）

```bash
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(48))"   # 填入 .env 的 SECRET_KEY
alembic upgrade head
python -m uvicorn main:app --reload
# 打开 http://127.0.0.1:8000/docs
```

Windows 激活虚拟环境：

```bash
.venv\Scripts\activate
```

### 前端本地开发（Vue 3 + Vite）

```bash
cd frontend
npm install
npm run dev
# 打开 http://localhost:5173（/api 自动代理到 http://127.0.0.1:8000）
```

## Docker 启动

前置：安装 Docker（macOS 推荐 OrbStack）。

```bash
docker compose up -d --build
docker compose ps
```

等 `STATUS` 变成 `Up (healthy)` 后，通过 Nginx 80 端口打开 <http://127.0.0.1/docs>（后端 `8000` 端口仅在容器内网暴露）。

Docker Compose 通过独立的一次性 `migrate` 服务先执行 `alembic upgrade head`，迁移完成后再启动多 Worker 的 `api` 服务（避免多 Worker 并发跑迁移冲突）。

- **2 核 2GB 推荐参数**：默认 `UVICORN_WORKERS=2`、`DB_POOL_SIZE=10`、`DB_MAX_OVERFLOW=10`（2 Worker 峰值最多 40 条 PG 连接），Argon2 密码哈希通过 `asyncio.to_thread` 卸载到线程池避免阻塞事件循环，Prometheus 指标通过 `PROMETHEUS_MULTIPROC_DIR` 自动跨 Worker 聚合。

### 数据

- Docker Compose 默认启动 `postgres:16-alpine` + `redis:7-alpine` + `api`
- PostgreSQL 数据存在命名卷 `postgres_data` 中
- `docker compose down` 保留数据；`docker compose down -v` 会删除数据卷

### 常用命令

```bash
docker compose logs -f api      # 看日志
docker compose exec api sh      # 进容器
docker compose exec api alembic current
docker compose up -d --build    # 改代码后重建
docker compose down             # 停止，保留数据
docker compose down -v          # 停止并删除数据
```

### 健康检查

- `/health` 会同时检查 PostgreSQL（`SELECT 1`）与 Redis（`PING`），任一不可用时返回 `503`
- `/health/live` 为轻量存活探针，不依赖外部组件
- 容器每 30 秒请求一次 `/health`
- `start_period` 15 秒，给迁移和启动留时间
- 连续失败 3 次标记为 `unhealthy`
- Docker 只标记状态，**不会因为 unhealthy 自动重启**；`restart: unless-stopped` 只在进程退出时生效

### 安全配置

- **内网隔离**：Docker Compose 默认不对外暴露 PostgreSQL（5432）和 Redis（6379）端口，数据库与 Redis 密码统一通过 `.env` 注入，Redis 开启 AOF 持久化（`redis_data` 卷）
- **认证防刷**：`/users/register`、`/users/login`、`/users/refresh` 接入基于 Redis 的按 IP 限流；`/users/login` 连续输错密码达阈值后临时锁定并返回 `429` + `Retry-After`
- **Token 安全**：`/users/refresh` 使用 Redis `GETDEL` 原子轮换防并发重放；`/users/logout` 仅吊销当前用户自己的 refresh token
- **响应与配置**：Nginx 隐藏版本号、禁止外网直接访问 `/metrics`，并注入 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`；`CORS_ORIGINS`、`ENABLE_DOCS` 与 `ENABLE_METRICS` 可通过环境变量配置
- **日志与链路追踪**：默认输出单行 JSON 结构化日志到 `stdout`（可通过 `LOG_FORMAT=text` / `LOG_TO_FILE=true` 调整）；Nginx 透传 `X-Request-ID`，FastAPI 自动关联到响应头、错误返回体及每条日志记录

### 监控看板（Prometheus + Grafana，按需启停）

仓库已内置 Prometheus 抓取配置与 Grafana 数据源/大屏模板（位于 `monitoring/`），在任意机器上都可按需启动，无需手工画图：

```bash
# 仅启动核心服务（不占额外内存）
docker compose up -d --build

# 按需同时启动 Prometheus + Grafana 看板
docker compose --profile monitoring up -d --build
```

- Grafana 默认绑定 `127.0.0.1:3000`（账号密码见 `.env` 中的 `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD`），登录后直接打开 **Dashboards → Learn API → Learn API Overview**，即可看到 QPS、5xx 错误率、P50/P95/P99 延迟、状态码分布与 PostgreSQL 连接池指标。
- 若部署在远程服务器，建议通过 SSH 端口转发访问大屏，无需对外暴露 3000 端口：`ssh -L 3000:127.0.0.1:3000 root@<服务器IP>`。

### 注意

- `.env` 不会打进镜像，通过 compose 的 `env_file` 注入；线上部署务必在 `.env` 中替换 `SECRET_KEY`、`POSTGRES_PASSWORD`、`REDIS_PASSWORD`；
- 构建默认使用清华 PyPI 源（`PIP_INDEX_URL` 构建参数），可覆盖；
- 容器里没有 `--reload`，改代码需要 `docker compose up -d --build`；
- SQLite 适合单实例演示，生产环境应换 MySQL/PostgreSQL。

## API

### 列表（分页 / 过滤 / 排序）

```http
GET /todos?limit=20&offset=0&done=true&sort=-created_at
```

- `limit`：1–100，默认 20
- `offset`：≥ 0，默认 0
- `done`：可选，`true` / `false`
- `sort`：`created_at`、`id`、`title`，前缀 `-` 表示倒序

响应：

```json
{
  "items": [
    {
      "id": 1,
      "title": "写文档",
      "done": false,
      "created_at": "2026-11-16T09:00:00",
      "updated_at": "2026-11-16T09:00:00"
    }
  ],
  "total": 1,
  "limit": 20,
  "offset": 0
}
```

### 游标分页（大数据量推荐）

```http
GET /todos/cursor?limit=20&done=true&cursor=<next_cursor>
```

- 按 `(created_at DESC, id DESC)` 稳定倒序，利用联合索引定位，避免 `OFFSET` 深分页全表扫描
- 不执行 `COUNT(*)`，通过多查 1 条（`limit + 1`）判断 `has_more` 并返回下一页 `next_cursor`

其余接口可在 `/docs` 里查看。

## 数据库迁移

模型变更后，生成并应用迁移：

```bash
alembic revision --autogenerate -m "描述"
alembic upgrade head
```

回滚一个版本：

```bash
alembic downgrade -1
```

## 测试

```bash
python -m pytest -q
```

## CI

每次 push 到 `main` 或提交 PR，GitHub Actions 会自动启动真实 `postgres:16-alpine` 与 `redis:7-alpine` 服务并执行：

1. `ruff check --select F,E9 .`
2. `mypy app main.py`
3. 在 PostgreSQL 上执行 `alembic upgrade head` → `alembic downgrade base` → `alembic upgrade head`
4. 单元测试（`python -m pytest -m "not integration" -q`）
5. 真实 PostgreSQL + Redis 集成测试（`RUN_INTEGRATION_TESTS=1 python -m pytest -m integration -v`，含 `/health`、`/metrics`、游标分页、`GETDEL` 原子刷新与登出黑名单）
