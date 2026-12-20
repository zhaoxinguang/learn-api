// Real structured data extracted directly from /Users/sakura/Developer/learn-api

window.LEARN_API_DATA = {
  evolutionPhases: [
    {
      id: "phase-1",
      step: "01",
      title: "基线搭建与配置外置",
      commits: ["698aa07", "831984b", "31681b8"],
      summary: "完成 FastAPI + SQLAlchemy + JWT + 密码哈希基础架构，并将配置从硬编码迁移至 pydantic-settings，实现 SECRET_KEY 缺失即 Fail-Fast 报错。",
      highlights: [
        "确立 app/routers + app/core + models/schemas 分层目录结构",
        "引入 pydantic-settings 自动读取 .env，禁止密钥硬编码进仓库",
        "统一 HTTPException 与 RequestValidationError 错误返回体格式"
      ],
      files: ["main.py", "app/core/config.py", "app/core/exceptions.py", "requirements.txt"]
    },
    {
      id: "phase-2",
      step: "02",
      title: "数据完整性与 Alembic 迁移",
      commits: ["add23f3", "b4649e6", "304af49"],
      summary: "修复 SQLite 数据库相对路径隐患，开启外键强约束与 WAL 并发模式；接入 Alembic 管理表结构演进，修复注册并发 409 冲突与 Argon2 依赖。",
      highlights: [
        "PRAGMA foreign_keys=ON + WAL 模式 + busy_timeout=5000",
        "Alembic 首版迁移 95eba64ddf19 建立 users / todos 表结构",
        "注册接口增加查重 + IntegrityError 双重防护，用户名重复精确返 409"
      ],
      files: ["app/database.py", "migrations/versions/95eba64ddf19_init_users_and_todos.py", "app/routers/users.py"]
    },
    {
      id: "phase-3",
      step: "03",
      title: "核心列表查询与稳定分页",
      commits: ["c0eb4a0", "dc9ab12"],
      summary: "为 Todo 列表增加 limit/offset 分页、done 过滤、白名单排序与时区时间戳；引入复合索引 (owner_id, created_at) 并以 id ASC 作为第二排序键解决分页重复。",
      highlights: [
        "迁移 9392d2d418b9 添加 created_at / updated_at 与复合索引",
        "order_by(order_clause, Todo.id.asc()) 彻底消除同时间戳翻页漂移",
        "Literal 排序白名单 + Query(ge=1, le=100) 校验防非法入参"
      ],
      files: ["app/routers/todos.py", "app/models.py", "migrations/versions/9392d2d418b9_add_todo_timestamps_and_indexes.py"]
    },
    {
      id: "phase-4",
      step: "04",
      title: "自动化测试、CI 护栏与容器化",
      commits: ["b9afc1f", "0dfee76", "e00a684"],
      summary: "搭建 Pytest + TestClient 隔离测试体系，配置 GitHub Actions 执行 ruff + pytest + 迁移可逆性校验，并编写多阶段 Dockerfile。",
      highlights: [
        "内存 SQLite + StaticPool 实现每条用例自动建表/删表隔离",
        "CI 自动执行 alembic upgrade head && alembic downgrade base",
        "多阶段 Dockerfile + 非 root appuser + 自动迁移启动入口"
      ],
      files: ["tests/conftest.py", ".github/workflows/ci.yml", "Dockerfile"]
    },
    {
      id: "phase-5",
      step: "05",
      title: "Redis 双 Token、PG16 与云端部署",
      commits: ["4b5cb31"],
      summary: "引入 Redis 7 实现 Access 黑名单主动登出与 Refresh Token 单次轮换；数据库升级为 PostgreSQL 16 + 连接池；升级 /health 探活并部署至阿里云公网。",
      highlights: [
        "POST /users/refresh 实现 Refresh Token 用完即毁轮换",
        "POST /users/logout 按剩余 TTL 写入 blacklist:{jti}，登出立即失效",
        "Docker Compose 编排 API + PG16 + Redis7，完成阿里云公网部署"
      ],
      files: ["app/core/redis.py", "app/core/security.py", "docker-compose.yml", "tests/test_health.py"]
    }
  ],

  interviewQAs: [
    {
      q: "1. 为什么用 FastAPI 和 SQLAlchemy？",
      tag: "技术选型",
      a: "FastAPI 原生基于类型注解与 Pydantic v2，自动生成 OpenAPI/Swagger 文档且参数校验零样板代码；SQLAlchemy 2.0 提供强类型 ORM 抽象与连接池管理，使本项目从本地 SQLite 平滑迁移到生产 PostgreSQL 时几乎零业务代码改动。"
    },
    {
      q: "2. 密码为什么不能明文存？bcrypt 和 Argon2 区别？",
      tag: "密码安全",
      a: "防止拖库后用户密码（及撞库口令）直接泄露。bcrypt 计算成本主要消耗 CPU 且有 72 字节截断限制；Argon2（本项目通过 pwdlib[argon2] 采用）是 PHC 竞赛胜出者，属于内存硬算法，可同时配置内存与并行度，抗 GPU/ASIC 硬件破解能力远强于 bcrypt。"
    },
    {
      q: "3. JWT 签发后怎么让它失效？",
      tag: "双 Token + Redis",
      a: "本项目在 JWT Payload 嵌入唯一 jti 与 type：Access Token 设为 60 分钟短过期，主动登出时计算 remaining = exp - now 写入 Redis blacklist:{jti} 并设 EX=remaining 自动过期；Refresh Token（7 天）存入 Redis 白名单 refresh:{jti}，刷新时立即删除旧键实现轮换。"
    },
    {
      q: "4. 用户 Todo 有 10 万条，列表接口怎么改？",
      tag: "性能演进",
      a: "当前已具备复合索引 (owner_id, created_at) 和 id 第二排序键，但大偏移量 OFFSET 仍需扫描丢弃前 N 行且 COUNT(*) 开销大。下一步改造为游标分页（Cursor/Keyset Pagination）：WHERE (created_at, id) < (:ts, :id) LIMIT :n，同时取消全量 total 改为 has_more 探测（多查 1 条）。"
    },
    {
      q: "5. 两个请求同时注册同一个用户名会怎样？",
      tag: "并发竞态",
      a: "存在经典 TOCTOU 竞态：两个请求都通过了前置 SELECT 查重。本项目在 users.username 上建立了数据库级 UNIQUE 索引，并在 app/routers/users.py 捕获 sqlalchemy.exc.IntegrityError 后执行 db.rollback()，统一返回语义准确的 409 Conflict。"
    },
    {
      q: "6. 这条查询慢，你怎么定位？",
      tag: "慢查询排查",
      a: "分层排查：① 看 log_requests 中间件记录的请求耗时；② 开启 PostgreSQL 慢查询日志并用 EXPLAIN (ANALYZE, BUFFERS) 检查是否走 Seq Scan 还是 Index Scan；③ 检查复合索引列顺序与排序方向是否匹配，排查 OFFSET 深分页与隐式类型转换。"
    },
    {
      q: "7. 服务怎么部署？挂了怎么排查？",
      tag: "运维交付",
      a: "阿里云主机通过 Docker Compose 编排 API + PG16 + Redis7，容器启动自动跑 alembic upgrade head。排查路径：docker compose ps 看健康状态 → curl /health 查 DB 连通性（200/503）→ docker compose logs -f api 与 logs/app.log 查堆栈 → 检查容器 OOM 或依赖服务探活状态。"
    },
    {
      q: "8. QPS 涨 100 倍，你先动哪里？",
      tag: "高并发扩展",
      a: "遵循投入产出比排序：① Uvicorn 多 Worker / 水平多实例 + Nginx 负载均衡；② 路由与数据库访问全异步化（asyncpg + redis.asyncio）并调优连接池/PgBouncer；③ 热读列表/用户信息加 Redis 缓存与游标分页；④ 数据库读写分离、按 owner_id 分区与限流熔断。"
    }
  ],

  archNodes: {
    client: {
      file: "Swagger UI / locustfile.py / tests",
      title: "客户端与压测入口",
      desc: "统一通过 HTTP JSON 与 OAuth2 Bearer Token 访问服务。Swagger 已配置 persistAuthorization=True 方便调试，locustfile.py 预置 500 并发虚拟用户读写 3:2 压测场景。",
      facts: [
        "认证方式：Authorization: Bearer <access_token>",
        "登录表单遵循 OAuth2PasswordRequestForm 标准",
        "支持前端 Vite 开发源 localhost:5173 跨域联调"
      ]
    },
    middleware: {
      file: "main.py + app/core/middleware.py",
      title: "ASGI 中间件层（CORS + 请求耗时审计）",
      desc: "每个进入 FastAPI 的请求先经过 CORS 与 log_requests 中间件，利用 time.perf_counter() 精确统计毫秒级延迟，即使下游抛异常也能在 finally 块中落盘状态码 500。",
      facts: [
        "log_requests 记录 METHOD PATH -> STATUS (xx.x ms)",
        "CORSMiddleware 允许凭据与标准方法（待配置化）",
        "统一挂载 users.router 与 todos.router"
      ]
    },
    exceptions: {
      file: "app/core/exceptions.py + main.py",
      title: "全局统一异常处理器",
      desc: "接管 StarletteHTTPException、RequestValidationError 与兜底 Exception，确保前端永远收到一致的 {code, message, path} JSON 协议，并对 422 的 ctx 对象进行安全 JSON 序列化清洗。",
      facts: [
        "HTTP 异常保留原 headers（如 401 的 WWW-Authenticate）",
        "422 校验错误自动清洗非 JSON 原始输入对象",
        "未知 500 异常记录完整 traceback，对外隐藏敏感细节"
      ]
    },
    logger: {
      file: "main.py (logging.basicConfig)",
      title: "双通道日志与轮转存储",
      desc: "同时输出到终端 StreamHandler（便于 docker compose logs 查看）与 RotatingFileHandler 文件轮转，单文件上限 10MB、最多保留 5 份备份，防止长期运行打满磁盘。",
      facts: [
        "日志目录：项目根目录 logs/app.log 自动创建",
        "日志级别由 .env 的 LOG_LEVEL 控制（默认 INFO）",
        "单文件 10MB × 5 轮转，UTF-8 编码"
      ]
    },
    auth: {
      file: "app/dependencies.py + app/core/security.py",
      title: "JWT 鉴权与 Redis 黑名单依赖",
      desc: "通过 FastAPI Depends(get_current_user) 注入到所有受保护接口。解码 HS256 JWT，严格校验 type=='access' 与 jti，查询 Redis 黑名单后再加载数据库用户实体。",
      facts: [
        "decode_token 强制验证 expected_type 防止令牌混用",
        "r.exists(f'blacklist:{jti}') 拦截已主动登出的 Access Token",
        "任何环节失败统一抛 401 并附带 WWW-Authenticate: Bearer"
      ]
    },
    router: {
      file: "app/routers/users.py & todos.py + app/schemas.py",
      title: "核心业务路由与 Pydantic v2 校验",
      desc: "承载用户注册/登录/刷新/登出与 Todo 全量 CRUD。所有 Todo 查询强制绑定 owner_id == current_user.id，且更新/删除/查询他人资源统一返回 404。",
      facts: [
        "list_todos 支持 limit/offset/done/sort 白名单与 id 第二排序键",
        "update_todo 使用 model_dump(exclude_unset=True) 实现精准部分更新",
        "register 双重防重：前置查询 + UNIQUE IntegrityError 捕获返 409"
      ]
    },
    health: {
      file: "main.py (@app.get('/health'))",
      title: "数据库级健康探活端点",
      desc: "不同于仅返回 ok 的假探活，/health 会通过依赖注入拿到连接池会话并真实执行 SELECT 1。一旦数据库不可达立即记录异常并返回 503，供 Docker Healthcheck 与负载均衡摘流。",
      facts: [
        "正常返回：200 {\"status\":\"ok\",\"database\":\"ok\"}",
        "故障返回：503 {\"status\":\"error\",\"database\":\"unavailable\"}",
        "Docker HEALTHCHECK 每 30s 轮询，start_period 15s"
      ]
    },
    redis: {
      file: "app/core/redis.py + docker-compose.yml",
      title: "Redis 7 内存键值引擎",
      desc: "承担双 Token 状态管理：登录与刷新时写入 refresh:{jti} 白名单（EX 7 天），登出时写入 blacklist:{jti} 黑名单（EX 剩余有效秒数），TTL 到期自动清理，内存有界。",
      facts: [
        "refresh:{jti} -> user_id（单次使用即 DEL，防重放）",
        "blacklist:{jti} -> '1'（TTL = max(exp - now, 1)）",
        "单测通过 FakeRedis 替身零依赖运行"
      ]
    },
    postgres: {
      file: "app/database.py + app/models.py + migrations/",
      title: "PostgreSQL 16 + SQLAlchemy 连接池",
      desc: "生产使用 PostgreSQL 16 + psycopg3 驱动；引擎配置 pool_pre_ping 防止重启后拿到死连接，pool_size=20 / max_overflow=30 支持高峰 50 并发连接，30 分钟自动回收。",
      facts: [
        "pool_pre_ping=True, pool_size=20, max_overflow=30, pool_recycle=1800",
        "本地开发兼容 SQLite（自动启用 WAL + foreign_keys=ON）",
        "所有 Schema 变更由 Alembic 版本化管控"
      ]
    },
    logfile: {
      file: "logs/app.log",
      title: "持久化滚动日志文件",
      desc: "保存完整请求访问记录、耗时与未捕获 500 堆栈，支持故障发生后的事后复盘与慢接口排查。",
      facts: [
        "RotatingFileHandler 自动切分归档",
        "已被 .gitignore 忽略，不污染代码仓库",
        "后续可升级为 JSON 结构化日志对接 ELK/Loki"
      ]
    }
  },

  archScenarios: {
    create_todo: {
      title: "POST /todos · 正常创建任务",
      status: "201 Created",
      badgeClass: "emerald",
      latency: "14.2 ms",
      color: "#10b981",
      steps: [
        { node: "client", edge: "edge-client-mw", text: "客户端携带 Bearer Access Token 发送 POST /todos" },
        { node: "middleware", edge: "edge-mw-auth", text: "log_requests 启动高精度计时器，进入路由依赖解析" },
        { node: "auth", edge: "edge-auth-redis", text: "PyJWT 验证签名与 type='access'，提取 user_id=1 & jti" },
        { node: "redis", edge: "edge-auth-router", text: "Redis EXISTS blacklist:{jti} -> 0（未被吊销，放行）" },
        { node: "router", edge: "edge-router-pg", text: "Pydantic 校验 TodoCreate，绑定 owner_id=current_user.id" },
        { node: "postgres", edge: "edge-log-file", text: "PostgreSQL 执行 INSERT INTO todos 并 COMMIT 返回主键与时间戳" },
        { node: "logger", edge: null, text: "log_requests 记录: POST /todos -> 201 (14.2 ms)" }
      ],
      payload: `{
  "id": 42,
  "title": "配置 Nginx 反向代理",
  "done": false,
  "created_at": "2026-12-18T12:08:11+08:00",
  "updated_at": "2026-12-18T12:08:11+08:00"
}`
    },
    cross_user: {
      title: "GET /todos/42 · Bob 越权访问 Alice 的任务",
      status: "404 Not Found",
      badgeClass: "rose",
      latency: "8.7 ms",
      color: "#f43f5e",
      steps: [
        { node: "client", edge: "edge-client-mw", text: "用户 Bob (id=2) 尝试探测 Alice (id=1) 的 /todos/42" },
        { node: "middleware", edge: "edge-mw-auth", text: "入口中间件放行并记录请求开始时间" },
        { node: "auth", edge: "edge-auth-redis", text: "校验 Bob 的 Access Token 合法且未进黑名单" },
        { node: "router", edge: "edge-router-pg", text: "执行 db.get(Todo, 42) 查到记录，比对 item.owner_id(1) != 2" },
        { node: "exceptions", edge: "edge-mw-log", text: "故意抛出 404（非 403），避免向攻击者泄露 ID 42 存在" },
        { node: "logger", edge: null, text: "log_requests 记录: GET /todos/42 -> 404 (8.7 ms)" }
      ],
      payload: `{
  "code": 404,
  "message": "Todo not found",
  "path": "/todos/42"
}
// 安全设计：越权与不存在统一返回 404，防止横向越权枚举`
    },
    revoked_token: {
      title: "GET /todos · 使用已登出的旧 Token 重放",
      status: "401 Unauthorized",
      badgeClass: "amber",
      latency: "3.1 ms",
      color: "#f59e0b",
      steps: [
        { node: "client", edge: "edge-client-mw", text: "客户端携带虽未过期但已调用 /logout 的 Access Token" },
        { node: "middleware", edge: "edge-mw-auth", text: "请求进入 FastAPI 依赖注入鉴权环节" },
        { node: "auth", edge: "edge-auth-redis", text: "JWT 签名和时间本身仍有效，提取 jti='9f2a...c81b'" },
        { node: "redis", edge: "edge-mw-exc", text: "Redis EXISTS blacklist:9f2a...c81b -> 1（命中黑名单！）" },
        { node: "exceptions", edge: "edge-mw-log", text: "立即短路拦截，不查询 PostgreSQL，返回 401 + Bearer 头" },
        { node: "logger", edge: null, text: "log_requests 记录: GET /todos -> 401 (3.1 ms)" }
      ],
      payload: `HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer

{
  "code": 401,
  "message": "Could not validate credentials",
  "path": "/todos"
}`
    },
    validation_err: {
      title: "GET /todos?limit=101&sort=bad · 非法查询参数",
      status: "422 Unprocessable",
      badgeClass: "violet",
      latency: "1.9 ms",
      color: "#a78bfa",
      steps: [
        { node: "client", edge: "edge-client-mw", text: "客户端传入超限 limit=101 与白名单外的 sort=bad" },
        { node: "middleware", edge: "edge-mw-router", text: "路由参数解析阶段触发 FastAPI / Pydantic v2 校验" },
        { node: "router", edge: "edge-mw-exc", text: "Query(le=100) 与 Literal SortKey 拦截，触发 RequestValidationError" },
        { node: "exceptions", edge: "edge-mw-log", text: "validation_exception_handler 清洗 ctx 为可序列化统一结构" },
        { node: "logger", edge: null, text: "log_requests 记录: GET /todos -> 422 (1.9 ms)" }
      ],
      payload: `{
  "code": 422,
  "message": "Validation error",
  "errors": [
    { "loc": ["query", "limit"], "msg": "Input should be <= 100" },
    { "loc": ["query", "sort"], "msg": "Input should be 'created_at', '-created_at', ..." }
  ],
  "path": "/todos"
}`
    },
    health_fail: {
      title: "GET /health · PostgreSQL 连接中断探活",
      status: "503 Unavailable",
      badgeClass: "rose",
      latency: "102.4 ms",
      color: "#f43f5e",
      steps: [
        { node: "client", edge: "edge-client-mw", text: "Docker Healthcheck 每 30s 定时探测 /health" },
        { node: "middleware", edge: "edge-mw-health", text: "无需鉴权，直接路由至 health(db=Depends(get_db))" },
        { node: "health", edge: "edge-health-pg", text: "向数据库发送轻量级探活语句 SELECT 1" },
        { node: "postgres", edge: "edge-mw-log", text: "PostgreSQL 不可达抛出连接异常，被 except 捕获" },
        { node: "logger", edge: "edge-log-file", text: "logger.exception 落盘告警堆栈，返回 503 供编排层感知" }
      ],
      payload: `HTTP/1.1 503 Service Unavailable

{
  "status": "error",
  "database": "unavailable"
}`
    }
  },

  sampleTodos: [
    { id: 101, title: "编写 Alembic 初始迁移", done: true, created_at: "2026-12-18T09:00:00Z" },
    { id: 102, title: "接入 Redis JWT 黑名单", done: true, created_at: "2026-12-18T09:00:00Z" },
    { id: 103, title: "实现 Refresh Token 轮换", done: true, created_at: "2026-12-18T09:00:00Z" },
    { id: 104, title: "补充 22 个 Pytest 用例", done: true, created_at: "2026-12-18T09:00:00Z" },
    { id: 105, title: "配置 Nginx 反向代理与 HTTPS", done: false, created_at: "2026-12-18T10:30:00Z" },
    { id: 106, title: "改造游标分页消除深分页慢查询", done: false, created_at: "2026-12-18T11:15:00Z" },
    { id: 107, title: "运行 Locust 500 并发压测", done: false, created_at: "2026-12-18T11:15:00Z" },
    { id: 108, title: "EXPLAIN ANALYZE 校验索引命中", done: false, created_at: "2026-12-18T12:00:00Z" }
  ],

  apiEndpoints: [
    { method: "POST", path: "/users/register", group: "users", desc: "用户注册（Argon2 哈希 + 防并发重名）", auth: "公开", codes: "201, 409, 422", file: "app/routers/users.py:26" },
    { method: "POST", path: "/users/login", group: "users", desc: "OAuth2 表单登录，签发双 Token 并写 Redis 白名单", auth: "公开", codes: "200, 401, 422", file: "app/routers/users.py:46" },
    { method: "POST", path: "/users/refresh", group: "users", desc: "Refresh Token 轮换：删旧签新，防止重放", auth: "Refresh Body", codes: "200, 401, 422", file: "app/routers/users.py:66" },
    { method: "POST", path: "/users/logout", group: "users", desc: "主动登出：Access 进黑名单（按剩余 TTL），删 Refresh", auth: "Bearer Access", codes: "200, 401", file: "app/routers/users.py:100" },
    { method: "POST", path: "/todos", group: "todos", desc: "创建当前用户的 Todo", auth: "Bearer Access", codes: "201, 401, 422", file: "app/routers/todos.py:21" },
    { method: "GET", path: "/todos", group: "todos", desc: "分页/过滤/排序列表（+ id ASC 稳定第二排序键）", auth: "Bearer Access", codes: "200, 401, 422", file: "app/routers/todos.py:33" },
    { method: "GET", path: "/todos/{todo_id}", group: "todos", desc: "获取单条 Todo（跨用户越权隐身返 404）", auth: "Bearer Access", codes: "200, 401, 404", file: "app/routers/todos.py:65" },
    { method: "PUT", path: "/todos/{todo_id}", group: "todos", desc: "部分更新 Todo（exclude_unset=True）", auth: "Bearer Access", codes: "200, 401, 404, 422", file: "app/routers/todos.py:77" },
    { method: "DELETE", path: "/todos/{todo_id}", group: "todos", desc: "删除单条 Todo（带归属校验）", auth: "Bearer Access", codes: "204, 401, 404", file: "app/routers/todos.py:95" },
    { method: "GET", path: "/", group: "system", desc: "服务存活欢迎响应", auth: "公开", codes: "200", file: "main.py:72" },
    { method: "GET", path: "/health", group: "system", desc: "数据库 SELECT 1 真实探活，异常返 503", auth: "公开", codes: "200, 503", file: "main.py:77" }
  ],

  testSuites: [
    {
      file: "tests/test_auth.py",
      count: 7,
      focus: "认证、安全隔离与双 Token 轮换",
      cases: [
        "test_register_ok (201 且不泄露密码哈希)",
        "test_register_duplicate (重复用户名精确 409)",
        "test_login_wrong_password (错误密码 401)",
        "test_register_short_password (密码过短 422)",
        "test_refresh_token_rotation (轮换后旧 Refresh 重用 401)",
        "test_logout_revokes_access_and_refresh_tokens (登出立即吊销双令牌)",
        "test_refresh_token_cannot_be_used_as_access_token (防令牌混用 401)"
      ]
    },
    {
      file: "tests/test_todos.py",
      count: 12,
      focus: "多租户隔离、CRUD、分页排序与参数边界",
      cases: [
        "test_requires_auth (未鉴权访问 401)",
        "test_crud_flow (完整增查删与时间戳校验)",
        "test_cross_user_isolation (Bob 查 Alice 返 404 不泄露存在性)",
        "test_empty_title (空白标题 422)",
        "test_pagination (两页无重复、总数一致)",
        "test_list_rejects_invalid_query × 5 参数化用例 (limit=0/101, offset=-1, sort=bad, done=notabool)",
        "test_filter_and_sort (done 过滤与正反排序)",
        "test_timestamps (更新后 created_at 不变、updated_at 递增)"
      ]
    },
    {
      file: "tests/test_health.py",
      count: 2,
      focus: "健康检查与故障注入",
      cases: [
        "test_health_ok (正常探活返 200 + database: ok)",
        "test_health_db_unavailable (注入 BrokenSession 模拟断库返 503)"
      ]
    },
    {
      file: "tests/test_schema.py",
      count: 1,
      focus: "数据库底层约束校验",
      cases: [
        "test_foreign_key_enforced (插入非法 owner_id=9999 必须触发 IntegrityError)"
      ]
    }
  ],

  pipelineStages: [
    {
      id: "ci-lint",
      name: "1. Ruff 静态检查",
      cmd: "ruff check --select F,E9 .",
      desc: "GitHub Actions 秒级拦截语法错误与未定义变量，配合 concurrency 自动取消过期 PR 运行。"
    },
    {
      id: "ci-test",
      name: "2. Pytest 隔离单测",
      cmd: "python -m pytest -q (22 passed)",
      desc: "内存 SQLite + FakeRedis 全量运行 22 个核心用例，无需启动外部 DB/Redis 容器。"
    },
    {
      id: "ci-migrate",
      name: "3. 迁移可逆性校验",
      cmd: "alembic upgrade head && alembic downgrade base",
      desc: "在临时 ci.db 上验证每次表结构变更既能升到最新，也能干净回滚，杜绝“不可逆迁移事故”。"
    },
    {
      id: "docker-build",
      name: "4. 多阶段镜像构建",
      cmd: "docker compose up -d --build",
      desc: "builder 阶段走清华源装入 /opt/venv；runtime 阶段切非 root appuser，镜像轻量安全。"
    },
    {
      id: "compose-up",
      name: "5. 三件套编排探活",
      cmd: "PG pg_isready + Redis ping -> alembic -> uvicorn -> /health",
      desc: "db 与 redis 均 healthy 后拉起 api，自动执行迁移，每 30s 探活 /health，交付阿里云公网。"
    }
  ],

  qpsUpgrades: [
    {
      id: "workers",
      title: "多 Worker 进程 (Uvicorn/Gunicorn)",
      desc: "从单进程扩展至 4~8 Worker 并开启 Nginx 反向代理分发",
      multiplier: 4.5,
      latencyFactor: 0.65,
      solves: "单核 GIL 与单进程吞吐上限"
    },
    {
      id: "async_io",
      title: "全链路异步化 (asyncpg + redis.asyncio)",
      desc: "将同步 def 路由与 ORM 升级为 AsyncSession，消除线程池切换开销",
      multiplier: 2.6,
      latencyFactor: 0.58,
      solves: "高并发下同步 DB I/O 占满线程池"
    },
    {
      id: "cursor_pg",
      title: "游标分页 + 取消全量 COUNT(*)",
      desc: "采用 Keyset Pagination + has_more 探测，消除大表 OFFSET 扫描",
      multiplier: 1.9,
      latencyFactor: 0.45,
      solves: "10 万+ 数据深分页慢查询"
    },
    {
      id: "redis_cache",
      title: "Redis 热点缓存 + 鉴权信息轻缓存",
      desc: "缓存用户基础信息（免除每次请求查 PG User 表）与高频列表首页",
      multiplier: 2.5,
      latencyFactor: 0.5,
      solves: "每次鉴权都触发 db.get(User) 的读放大"
    },
    {
      id: "read_replica",
      title: "PG 连接池外置 (PgBouncer) + 读写分离",
      desc: "多实例横向扩展 + 写主读从，配合限流与熔断保护核心库",
      multiplier: 2.2,
      latencyFactor: 0.72,
      solves: "多容器实例下的 PostgreSQL 连接数风暴"
    }
  ],

  roadmapColumns: [
    {
      priority: "P0 · 近期直接落地",
      badge: "源自 progress.txt TODO",
      tone: "cyan",
      items: [
        {
          title: "Nginx 反向代理与 HTTPS (TLS)",
          detail: "暴露标准 80/443 端口、隐藏 8000 内部端口，统一配置 Gzip、请求体大小限制、基础限流及 Let's Encrypt 自动续签。"
        },
        {
          title: "游标分页 (Cursor Pagination)",
          detail: "为 GET /todos 新增 cursor 参数（编码 created_at + id），用索引范围扫描替代 OFFSET，解决 10 万条数据深分页性能断崖。"
        },
        {
          title: "Locust 压测 + EXPLAIN ANALYZE 闭环",
          detail: "运行已有 locustfile.py 建立 QPS / P95 / P99 基线，对慢查询做 PostgreSQL 执行计划分析并沉淀压测报告。"
        }
      ]
    },
    {
      priority: "P1 · 架构与安全进阶",
      badge: "面向高并发与攻防",
      tone: "emerald",
      items: [
        {
          title: "全异步引擎 + 避免鉴权每次查库",
          detail: "升级 SQLAlchemy AsyncEngine (asyncpg) 与异步 Redis；将 user 状态做短 TTL 缓存，减少每次受保护请求对 PG 的固定回表。"
        },
        {
          title: "安全加固与 Refresh 家族重放检测",
          detail: "登录接口接入 Redis 滑动窗口防爆破限流；CORS 白名单移入 Settings 环境变量；检测已消费 Refresh Token 遭二次重放时吊销整条 Token 家族。"
        },
        {
          title: "可观测性升级（Health + 链路追踪）",
          detail: "/health 同时探测 PostgreSQL 与 Redis 连通性；log_requests 注入 X-Request-ID 贯穿 JSON 结构化日志，并接入 Prometheus 指标。"
        }
      ]
    },
    {
      priority: "P2 · 代码库审计修缮",
      badge: "基于源码真实发现",
      tone: "amber",
      items: [
        {
          title: "消除 Starlette 422 弃用警告",
          detail: "将 app/core/exceptions.py 中 HTTP_422_UNPROCESSABLE_ENTITY 更新为 HTTP_422_UNPROCESSABLE_CONTENT，使 pytest 零 warning 运行。"
        },
        {
          title: "整理重复脚本与同步文档数据",
          detail: "清理根目录与 scripts/ 重复的 test.py / locustfile.py，将 README.md 的测试数量从 17 更新为真实的 22 个。"
        },
        {
          title: "生产密钥与 Redis 持久化加固",
          detail: "将 docker-compose.yml 中 PostgreSQL 凭据参数化（禁止默认 postgres/postgres 上公网），为 Redis 开启 AOF 持久化防止重启丢失黑名单。"
        }
      ]
    }
  ],

  codeFiles: [
    {
      path: "main.py",
      role: "应用入口与中间件装配",
      summary: "组装 FastAPI 实例、RotatingFileHandler 双通道日志、CORS 与 log_requests 中间件、三类全局异常处理器，以及执行 SELECT 1 的 /health 探活端点。",
      code: `app = FastAPI(
    title=settings.app_name,
    swagger_ui_parameters={"persistAuthorization": True},
)

app.middleware("http")(log_requests)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", ...])
app.add_exception_handler(StarletteHTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)

@app.get("/health", tags=["health"])
def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Health check failed: database unreachable")
        return JSONResponse(status_code=503, content={"status": "error", "database": "unavailable"})
    return {"status": "ok", "database": "ok"}`
    },
    {
      path: "app/core/security.py",
      role: "Argon2 密码哈希与双 JWT 签发",
      summary: "采用 pwdlib 推荐的 Argon2 哈希密码；分别签发携带 jti 与 type 声明的 Access Token (60m) 和 Refresh Token (7d)，decode_token 强制校验令牌类型。",
      code: `pwd_context = PasswordHash.recommended()

def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {"sub": str(user_id), "exp": expire, "jti": uuid4().hex, "type": "access"}
    return jwt.encode(payload, settings.secret_key, algorithm=settings.algorithm)

def decode_token(token: str, expected_type: str) -> dict:
    payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    if payload.get("type") != expected_type or not payload.get("jti"):
        raise jwt.InvalidTokenError("Invalid token type")
    return payload`
    },
    {
      path: "app/dependencies.py",
      role: "核心鉴权依赖注入",
      summary: "解析 OAuth2 Bearer Token，依次校验 JWT 签名/类型、Redis 黑名单 blacklist:{jti} 以及数据库中用户存在性。",
      code: `def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
    r: redis.Redis = Depends(get_redis),
) -> models.User:
    payload = decode_token(token, expected_type="access")
    user_id = int(payload["sub"])
    jti = payload["jti"]

    if r.exists(f"blacklist:{jti}"):
        raise credentials_exc

    user = db.get(models.User, user_id)
    if not user:
        raise credentials_exc
    return user`
    },
    {
      path: "app/routers/users.py",
      role: "注册防重、双 Token 轮换与主动登出",
      summary: "实现并发安全的 409 注册、登录写 Redis 白名单、refresh 删旧签新轮换，以及 logout 按剩余秒数写入黑名单。",
      code: `# Refresh Token 轮换：旧的立即失效，签发一对新的
r.delete(f"refresh:{jti}")
new_access_token = create_access_token(user.id)
new_refresh_token, new_jti, ttl = create_refresh_token(user.id)
r.set(f"refresh:{new_jti}", str(user.id), ex=ttl)

# Logout：按剩余有效时间写黑名单，自动过期不占内存
remaining = max(exp - int(datetime.now(timezone.utc).timestamp()), 1)
r.set(f"blacklist:{jti}", "1", ex=remaining)`
    },
    {
      path: "app/routers/todos.py",
      role: "租户隔离 CRUD 与稳定分页",
      summary: "使用 Literal 排序白名单、owner_id 隔离过滤（越权返 404）、order_by(order_clause, Todo.id.asc()) 保证同时间戳翻页不重复。",
      code: `items = (
    query.order_by(order_clause, models.Todo.id.asc())
    .offset(offset)
    .limit(limit)
    .all()
)

# 单条操作统一隐藏他人数据存在性
item = db.get(models.Todo, todo_id)
if not item or item.owner_id != current_user.id:
    raise HTTPException(status_code=404, detail="Todo not found")`
    },
    {
      path: "app/database.py",
      role: "双引擎连接池与 SQLite WAL 优化",
      summary: "配置 pool_pre_ping、pool_size=20、max_overflow=30 与 30 分钟连接回收；检测到 SQLite 时自动监听连接事件开启 WAL、busy_timeout 与外键约束。",
      code: `engine_kwargs: dict = {
    "pool_pre_ping": True,
    "pool_size": 20,
    "max_overflow": 30,
    "pool_timeout": 10,
    "pool_recycle": 1800,
}

def sqlite_pragmas(dbapi_connection, connection_record):
    cur = dbapi_connection.cursor()
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=5000")
    cur.execute("PRAGMA foreign_keys=ON")
    cur.close()`
    },
    {
      path: "tests/conftest.py",
      role: "零外部依赖的测试替身体系",
      summary: "使用内存 SQLite (StaticPool) 配合 autouse fixture 实现用例级表重建隔离，并以 FakeRedis 覆盖 get_redis 依赖。",
      code: `class FakeRedis:
    """内存版 Redis 替身，让单测不依赖外部 Redis 服务。"""
    def __init__(self):
        self._store: dict[str, str] = {}
    ...

app.dependency_overrides[get_db] = override_get_db
app.dependency_overrides[get_redis] = override_get_redis`
    },
    {
      path: "Dockerfile + docker-compose.yml",
      role: "多阶段安全镜像与三件套编排",
      summary: "builder 与 runtime 分离构建，非 root appuser 运行，depends_on 等待 PG 与 Redis 均 healthy 后启动，自动执行迁移并提供 /health 探活。",
      code: `USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \\
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)" || exit 1
CMD ["sh", "-c", "alembic upgrade head && uvicorn main:app --host 0.0.0.0 --port \${PORT:-8000}"]`
    }
  ],

  deepDives: {
    redisWhitelist: {
      id: "qa-redis-whitelist",
      badge: "深度解答 01 · 安全机制",
      title: "Redis 白名单有什么作用？它是怎么实现删除的？",
      summary: "本项目采用「Access 黑名单 + Refresh 白名单」组合：高频短命的 Access Token 只把主动登出的放入黑名单；低频长命（7 天）且具备续签高权限的 Refresh Token 则采用白名单，只有 Redis 里显式登记过的 jti 才被服务端承认。",
      roles: [
        {
          title: "1. 单次轮换防重放（Token Rotation）",
          desc: "每次调用 POST /users/refresh 时，先校验 refresh:{jti} 是否存在于白名单且归属该用户，通过后立刻删旧签新。即使旧 Refresh 被中间人截获，二次重放也会因白名单查不到（None）直接 401。"
        },
        {
          title: "2. 服务端主动撤权（登出 / 强制踢下线）",
          desc: "JWT 天生无状态，原本 7 天内签发出去就收不回来。有了白名单后，只要删掉 Redis 里的键，哪怕客户端手里还攥着未过期且签名合法的 Refresh Token，也再也换不出新的 Access Token。"
        },
        {
          title: "3. 内存有界（TTL 自动回收）",
          desc: "白名单仅在登录和刷新时读写（低频），且每个键都绑定了 7 天 TTL（ex=604800），不会像永久表一样无限膨胀。"
        }
      ],
      deleteModes: [
        {
          mode: "路径 A · 刷新轮换时主动删除",
          file: "app/routers/users.py:89",
          code: "r.delete(f\"refresh:{jti}\")\nr.set(f\"refresh:{new_jti}\", str(user.id), ex=ttl)",
          desc: "用户用旧 Refresh 换取新双 Token 时，服务端立即 DEL 旧键并写入新键，确保每枚 Refresh 只能成功使用一次。"
        },
        {
          mode: "路径 B · 主动登出时联动删除",
          file: "app/routers/users.py:116-120",
          code: "if body and body.refresh_token:\n    refresh_payload = decode_token(body.refresh_token, expected_type=\"refresh\")\n    r.delete(f\"refresh:{refresh_payload['jti']}\")",
          desc: "调用 POST /users/logout 时，除了把当前 Access 按剩余有效期写入 blacklist:{jti}，若传入了 refresh_token 也会同步 DEL 对应的白名单键。"
        },
        {
          mode: "路径 C · TTL 到期自动删除",
          file: "app/routers/users.py:58 & 92",
          code: "r.set(f\"refresh:{jti}\", str(user.id), ex=604800)",
          desc: "哪怕用户直接卸载 App 永不登出，7 天（604800s）后 Redis 会通过惰性删除 + 定期抽样删除自动回收该键。"
        }
      ],
      proTip: "生产进阶优化：目前 users.py 中 r.get() 和 r.delete() 是两次独立调用，极端高并发下同一 Refresh 同时到达两次可能双双命中。生产环境可用 Redis 6.2+ 的原子命令 r.getdel(f'refresh:{jti}') 或 Lua 脚本实现“读取并删除”原子化。"
    },

    usernameRace: {
      id: "qa-username-race",
      badge: "深度解答 03 · 并发与数据一致性",
      title: "用户名查重失效时，如何保证数据库不写重复？已写入脏数据怎么查？",
      summary: "Python 代码里的前置 if exists: 检查在并发场景下存在经典 TOCTOU（检查与使用时间差）竞态。真正兜底保证不写重复的不是应用代码，而是数据库引擎层的 UNIQUE 唯一索引原子锁。",
      raceSteps: [
        { actor: "并发请求 A", action: "SELECT users WHERE username='alice' → 未找到（通过检查）" },
        { actor: "并发请求 B", action: "同一毫秒执行 SELECT → 同样未找到（前置检查失效！）" },
        { actor: "数据库内核锁", action: "A 与 B 同时 INSERT，PG/SQLite 对唯一索引键 ix_users_username 加排他锁；A 先提交落盘，B 阻塞后触发 UniqueViolation" },
        { actor: "FastAPI 兜底", action: "app/routers/users.py:39 捕获 IntegrityError → db.rollback() → 优雅返回 409 Conflict，脏数据根本进不了库" }
      ],
      auditSql: `-- 1. 如果历史表没加 UNIQUE 约束，排查已存在的重复用户名：
SELECT username, COUNT(*) AS dup_count, ARRAY_AGG(id ORDER BY id) AS user_ids
FROM users
GROUP BY username
HAVING COUNT(*) > 1;

-- 2. 排查仅大小写不同（如 Alice vs alice）导致的逻辑重复：
SELECT LOWER(TRIM(username)) AS norm_name, COUNT(*)
FROM users
GROUP BY LOWER(TRIM(username))
HAVING COUNT(*) > 1;

-- 3. 清理重复后，PostgreSQL 线上无锁补建大小写不敏感唯一索引：
CREATE UNIQUE INDEX CONCURRENTLY uq_users_username_lower
ON users (LOWER(username));`
    },

    largeScaleTodo: {
      id: "qa-large-todo",
      badge: "深度解答 02 · 大数据量接口改造",
      title: "Todo 达到 10 万+ 条时，查找和修改接口具体怎么改？",
      tabs: [
        {
          key: "list",
          label: "列表查找 GET /todos",
          problem: "当前实现使用 OFFSET 深分页 + query.count()：翻到第 5000 页时数据库必须顺序扫描并丢弃前 10 万行，且每次翻页都要全量 COUNT(*) 一遍。",
          beforeCode: `# 改造前 (app/routers/todos.py)
total = query.count()                         # 痛点1：每次翻页都重算总数
items = (
    query.order_by(order_clause, Todo.id.asc())
    .offset(offset)                           # 痛点2：OFFSET 越大扫描丢弃越多
    .limit(limit)
    .all()
)`,
          afterCode: `# 改造后：游标分页 (Cursor / Keyset) + limit+1 探测 has_more
# cursor = base64({"created_at": "...", "id": 105})
if cursor:
    c_ts, c_id = decode_cursor(cursor)
    query = query.filter(
        tuple_(Todo.created_at, Todo.id) < (c_ts, c_id)   # B-Tree 直接 Seek 定位 O(log N)
    )

rows = query.order_by(Todo.created_at.desc(), Todo.id.desc()).limit(limit + 1).all()
has_more = len(rows) > limit
items = rows[:limit]
next_cursor = encode_cursor(items[-1]) if has_more else None`,
          indexSql: `-- 升级复合索引，与 ORDER BY 方向完全对齐，消除 Sort 排序节点：
CREATE INDEX ix_todos_owner_created_id
ON todos (owner_id, created_at DESC, id DESC);
-- 若高频按 done 筛选，可补 (owner_id, done, created_at DESC, id DESC)`
        },
        {
          key: "single_update",
          label: "单条查/改 PUT & DELETE",
          problem: "单条按主键 id 查找本身是 O(log N) 极快；但修改接口目前需要 SELECT 查归属 + UPDATE 写库 + db.refresh() 3 次数据库往返，且多端并发编辑存在静默覆盖风险。",
          beforeCode: `# 改造前：3 次数据库往返 + 无并发冲突保护
item = db.get(models.Todo, todo_id)           # 1. SELECT
if not item or item.owner_id != current_user.id:
    raise HTTPException(404, "Todo not found")
for k, v in todo.model_dump(exclude_unset=True).items():
    setattr(item, k, v)
db.commit()                                   # 2. UPDATE
db.refresh(item)                              # 3. SELECT 刷新`,
          afterCode: `# 改造后：单条原子 UPDATE ... RETURNING + 乐观锁 version
stmt = (
    update(Todo)
    .where(Todo.id == todo_id, Todo.owner_id == current_user.id, Todo.version == todo.version)
    .values(**patch, version=Todo.version + 1, updated_at=func.now())
    .returning(Todo)                          # PostgreSQL 一次往返完成校验+更新+返回
)
updated = db.execute(stmt).scalar_one_or_none()
if not updated:
    # 区分是不存在(404)还是版本号过旧冲突(409)
    raise HTTPException(409, "Resource modified concurrently or not found")`,
          indexSql: `-- 批量场景补充（大数据量清理/批量勾选）：
-- 1. 提供 POST /todos/batch-update，单次限制 <= 200 条防长事务锁表
-- 2. 历史已完成任务归档：按批次 DELETE WHERE id IN (SELECT ... LIMIT 500)`
        }
      ]
    },

    slowQuerySteps: {
      id: "qa-slow-query",
      badge: "深度解答 04 · 慢查询全链路拆解",
      title: "慢查询排查的每一步具体是什么意思、起什么作用？",
      steps: [
        {
          step: "STEP 01",
          title: "应用层耗时定界（log_requests 中间件）",
          what: "查看 logs/app.log 或 docker compose logs 中的 `GET /todos -> 200 (482.3 ms)`。",
          why: "先做宏观定界：区分是「全局变慢（CPU/连接池打满/网络抖动）」还是「单个接口在特定参数（如 offset=50000）下变慢」，避免盲目调库。"
        },
        {
          step: "STEP 02",
          title: "数据库慢日志定位具体 SQL（pg_stat_statements）",
          what: "开启 PostgreSQL `log_min_duration_statement = 100`（记录超 100ms SQL）并查 `pg_stat_statements` 视图按 total_exec_time / mean_exec_time 排序。",
          why: "一个接口里往往包含鉴权查用户 + COUNT(*) + 列表查询多条 SQL，加上 Redis 与 JSON 序列化。这一步把慢的罪魁祸首精准锁定到某一条具体 SQL。"
        },
        {
          step: "STEP 03",
          title: "EXPLAIN (ANALYZE, BUFFERS) 解剖真实执行计划",
          what: "在 psql 中对慢 SQL 加上 EXPLAIN (ANALYZE, BUFFERS) 真跑一遍：EXPLAIN 看计划，ANALYZE 给出真实耗时与行数，BUFFERS 给出内存命中（shared hit）与磁盘读（shared read）。",
          why: "看穿数据库内部到底是怎么找数据的：是否走了致命的 Seq Scan（全表扫）、Sort 是否溢出到磁盘（external merge Disk）、Rows Removed by Filter 扔掉了多少无用行。"
        },
        {
          step: "STEP 04",
          title: "索引核对、SQL 改写与量化复验",
          what: "对照执行计划排查：是否违背复合索引最左前缀、索引列是否被套函数导致失效、是否因深 OFFSET 或统计信息陈旧（需 ANALYZE todos）选错计划；改造后再跑一次 EXPLAIN 对比耗时。",
          why: "确保优化建立在可量化的执行计划指标上（例如从 Seq Scan 86ms → Index Only Scan 1.4ms），而不是拍脑袋加无效索引拖慢写入。"
        }
      ],
      explainGlossary: [
        { term: "Seq Scan", meaning: "全表顺序扫描。数据一多就是性能杀手，通常说明缺少合适索引或索引失效。", tone: "rose" },
        { term: "Index Scan / Index Only Scan", meaning: "走 B-Tree 索引定位；Index Only Scan 连回表取数据行都省了，速度最快。", tone: "emerald" },
        { term: "actual time=0.1..84.5 rows=20", meaning: "第一条返回耗 0.1ms，全部返回耗 84.5ms；若预估 rows 与实际相差悬殊说明统计信息过期。", tone: "amber" },
        { term: "Buffers: shared hit=120 read=850", meaning: "hit=内存缓存命中（极快），read=磁盘物理读（极慢），read 高说明索引过大或工作集超内存。", tone: "cyan" }
      ]
    },

    workersAndAsync: {
      id: "qa-workers-async",
      badge: "深度解答 05 · 并发模型本质",
      title: "什么是多 Worker？什么是数据异步化访问？",
      summary: "一句话区分：多 Worker 是「多开几个独立进程吃满多核 CPU」，数据异步化是「单个进程内遇到数据库/Redis 网络等待时不等死，立刻切换去服务别的请求」。两者解决不同维度的瓶颈，合起来才能扛住百倍 QPS。",
      compare: [
        {
          title: "多 Worker（Multi-Process）",
          current: "现状：Dockerfile 里 `uvicorn main:app` 只启动 1 个进程，受 Python GIL 限制只能吃满 1 核 CPU。",
          upgrade: "升级：`uvicorn main:app --workers 4` 或 `gunicorn -k uvicorn.workers.UvicornWorker -w 4`，由 Master 拉起多个独立子进程并行吃满多核。",
          bestFor: "释放多核 CPU，加速 Argon2 密码哈希、JWT 加解密、Pydantic 校验与 JSON 序列化。",
          pitfall: "⚠ 必踩避坑：① 每个 Worker 都有独立连接池，4 Worker × 50 连接 = 200 连接会打爆 PG 默认 100 上限（需调小单池或加 PgBouncer）；② 内存不共享，所以黑名单/限流必须放 Redis！"
        },
        {
          title: "数据异步化访问（Async I/O）",
          current: "现状：路由是同步 `def`，驱动是同步 `psycopg` / `redis.Redis`。FastAPI 只能把请求扔给 40 个容量的线程池干等 I/O。",
          upgrade: "升级：路由改 `async def`，数据库换 `SQLAlchemy AsyncEngine + asyncpg`，Redis 换 `redis.asyncio`，所有网络 I/O 加上 `await`。",
          bestFor: "高并发 I/O 密集场景：请求 `await` 等数据库回包的几毫秒里，协程让出事件循环，单进程就能同时挂起上千并发连接，省去线程切换开销。",
          pitfall: "⚠ 必踩避坑：在 `async def` 路由里千万不能直接调用同步阻塞库（如同步 `requests`、同步 `db.query` 或纯 CPU 重计算的 Argon2），否则会卡死整个事件循环！重 CPU 必须走 `run_in_threadpool`。"
        }
      ]
    }
  }
};
