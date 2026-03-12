# Email Receiver

免费邮件接收系统，基于 **Cloudflare Email Routing + Workers + D1** 和 **Vercel (Next.js)**。

## 架构

```
发件方 → MX → Cloudflare Email Routing → Email Worker → D1 数据库
                                              ↓
                              Worker HTTP API (REST)
                                              ↓
                         Vercel Dashboard (Next.js 前端)
```

## 特性

- **Catch-all 收件** — 域名下任意地址均可接收
- **REST API** — 列表、查详情、删除、下载附件
- **Web Dashboard** — 收件箱 UI，支持搜索和分页
- **附件支持** — base64 存储在 D1
- **自动清理** — 邮件 60 秒后自动删除（可配置）
- **免费额度** — 每天约 99,000 封，每月约 300 万封

## 技术栈

| 组件 | 技术 |
|------|------|
| 邮件接收 | Cloudflare Email Routing + Workers |
| 数据库 | Cloudflare D1 (SQLite) |
| API | Cloudflare Workers (fetch handler) |
| Dashboard | Next.js (App Router, TypeScript, Tailwind CSS) |
| Dashboard 托管 | Vercel |

## 项目结构

```
├── cloudflare-worker/           # Cloudflare Worker（收邮件 + API）
│   ├── src/index.ts             # email handler + REST API
│   ├── schema.sql               # D1 建表 SQL
│   └── wrangler.toml            # Worker 配置
├── src/                         # Next.js Dashboard
│   ├── app/
│   │   ├── api/                 # 代理路由（转发到 Worker API）
│   │   │   ├── emails/          # 邮件列表/详情/附件
│   │   │   └── auth/            # 登录/登出
│   │   ├── emails/[id]/         # 邮件详情页
│   │   ├── login/               # 登录页
│   │   └── page.tsx             # 收件箱首页
│   ├── components/              # UI 组件
│   ├── lib/                     # 工具库（auth, worker-api）
│   └── middleware.ts            # 路由保护
├── .github/workflows/           # GitHub Actions 自动部署 Worker
└── .env.local.example           # 环境变量模板
```

---

## 部署教程

### 前提条件

- 一个域名，已绑定到 Cloudflare（DNS 托管）
- GitHub 账号
- Vercel 账号（免费）
- Cloudflare 账号（免费）

### 第 1 步：生成 API Key

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

记下生成的值，后面多处要用（Worker Secret + Vercel 环境变量 + Dashboard 登录密码）。

### 第 2 步：创建 Cloudflare D1 数据库

1. 进入 [Cloudflare Dashboard](https://dash.cloudflare.com)
2. 左侧菜单 → **Storage & Databases** → **D1 SQL Database** → **Create**
3. 名称：`email-receiver-db`，位置选 Automatic
4. 创建后，复制 **Database ID**
5. 进入数据库 → **Console** 标签 → 粘贴 `cloudflare-worker/schema.sql` 内容 → Execute

### 第 3 步：配置并部署 Worker

1. 编辑 `cloudflare-worker/wrangler.toml`，将 `database_id` 替换为你的 D1 Database ID

2. 安装依赖并部署：
```bash
cd cloudflare-worker
npm install
npx wrangler login     # 浏览器授权
npx wrangler deploy    # 部署 Worker
```

3. 添加 Worker Secret：
```bash
npx wrangler secret put API_KEY
# 输入第 1 步生成的 API Key
```

4. 部署后记下 Worker URL，类似：`https://email-worker.xxx.workers.dev`

### 第 4 步：配置 Email Routing

1. Cloudflare Dashboard → 你的域名 → **Email** → **Email Routing**
2. 启用 Email Routing（自动配置 MX 记录）
3. 切到 **电子邮件 Workers** 标签 → 新建路由：
   - 匹配：`*`（Catch-all）
   - 动作：Send to Worker → `email-worker`

### 第 5 步：部署 Vercel Dashboard

1. Fork 或推送代码到 GitHub
2. 在 [Vercel](https://vercel.com) 导入 GitHub 仓库
3. 设置环境变量：

| 变量名 | 值 |
|--------|------|
| `WORKER_API_URL` | `https://email-worker.xxx.workers.dev`（你的 Worker URL） |
| `API_KEY` | 第 1 步生成的 API Key |

4. 部署完成后，访问 Vercel 分配的域名即可使用 Dashboard

### 第 6 步（可选）：GitHub Actions 自动部署 Worker

1. GitHub 仓库 → Settings → Secrets → 添加 `CLOUDFLARE_API_TOKEN`
2. Token 在 Cloudflare Dashboard → My Profile → API Tokens → Create Token → Edit Cloudflare Workers
3. 之后每次 push `cloudflare-worker/` 目录的改动会自动部署

---

## API 文档

**Base URL：** `https://email-worker.xxx.workers.dev`（你的 Worker URL）

**认证方式：** 所有请求需携带 `x-api-key` 请求头。

```
x-api-key: 你的API_KEY
```

---

### 列出邮件

```
GET /api/emails
```

**查询参数：**

| 参数 | 类型 | 说明 |
|------|------|------|
| `to` | string | 按收件地址精确过滤 |
| `from` | string | 按发件地址精确过滤 |
| `search` | string | 按主题模糊搜索 |
| `is_read` | `true` / `false` | 按已读/未读过滤 |
| `since` | ISO 8601 | 只返回此时间之后的邮件 |
| `page` | number | 页码（默认 1） |
| `limit` | number | 每页数量（默认 20，最大 100） |

**示例：**

```bash
# 列出所有邮件
curl -H "x-api-key: YOUR_KEY" https://email-worker.xxx.workers.dev/api/emails

# 按收件地址过滤
curl -H "x-api-key: YOUR_KEY" "https://email-worker.xxx.workers.dev/api/emails?to=test@example.com"

# 搜索 + 分页
curl -H "x-api-key: YOUR_KEY" "https://email-worker.xxx.workers.dev/api/emails?search=verification&limit=5"
```

**响应：**

```json
{
  "emails": [
    {
      "id": "uuid",
      "message_id": "<xxx@mail.example.com>",
      "from_address": "sender@example.com",
      "from_name": "Sender Name",
      "to_address": "receiver@yourdomain.com",
      "subject": "Email Subject",
      "is_read": false,
      "received_at": "2026-03-12T10:31:22.712Z",
      "created_at": "2026-03-12 10:31:22"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "total_pages": 3
  }
}
```

---

### 获取邮件详情

```
GET /api/emails/:id
```

自动标记为已读。返回完整邮件内容（含 body_text、body_html、headers、attachments）。

**示例：**

```bash
curl -H "x-api-key: YOUR_KEY" https://email-worker.xxx.workers.dev/api/emails/uuid-here
```

**响应：**

```json
{
  "id": "uuid",
  "message_id": "<xxx@mail.example.com>",
  "from_address": "sender@example.com",
  "from_name": "Sender Name",
  "to_address": "receiver@yourdomain.com",
  "subject": "Email Subject",
  "body_text": "Plain text content...",
  "body_html": "<html>HTML content...</html>",
  "headers": {
    "from": "sender@example.com",
    "to": "receiver@yourdomain.com",
    "subject": "Email Subject"
  },
  "is_read": true,
  "received_at": "2026-03-12T10:31:22.712Z",
  "attachments": [
    {
      "id": "att-uuid",
      "filename": "document.pdf",
      "content_type": "application/pdf",
      "size": 102400,
      "created_at": "2026-03-12 10:31:22"
    }
  ]
}
```

---

### 删除邮件

```
DELETE /api/emails/:id
```

**示例：**

```bash
curl -X DELETE -H "x-api-key: YOUR_KEY" https://email-worker.xxx.workers.dev/api/emails/uuid-here
```

**响应：**

```json
{ "success": true }
```

---

### 下载附件

```
GET /api/emails/:id/attachments/:attachmentId
```

返回附件二进制内容，Content-Type 为附件原始类型。

**示例：**

```bash
curl -H "x-api-key: YOUR_KEY" -o document.pdf \
  https://email-worker.xxx.workers.dev/api/emails/uuid/attachments/att-uuid
```

---

## 配置项

### Worker 环境变量（wrangler.toml [vars]）

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `EMAIL_TTL_SECONDS` | `60` | 邮件保留时间（秒），0 = 不自动删除 |
| `ALLOWED_ORIGIN` | `*` | CORS 允许的 Dashboard 域名 |

### Worker Secrets（wrangler secret put）

| Secret | 说明 |
|--------|------|
| `API_KEY` | API 认证密钥 |

### Vercel 环境变量

| 变量 | 说明 |
|------|------|
| `WORKER_API_URL` | Worker 的完整 URL |
| `API_KEY` | 同 Worker 的 API_KEY |

---

## 免费额度

| 资源 | 免费限制 | 说明 |
|------|---------|------|
| CF Email Routing | 无限 | 邮件接收不限量 |
| CF Worker 请求 | 100,000 次/天 | 收邮件 + API 查询共享 |
| D1 行写入 | 100,000 行/天 | 每封邮件约 1.01 行（优化后） |
| D1 行读取 | 5,000,000 行/天 | 不是瓶颈 |
| D1 存储 | 5 GB | 60s 自动清理，不积压 |
| Vercel | 100,000 次/天 | 仅 Dashboard 使用 |

**实际上限：每天约 99,000 封，每月约 300 万封。**

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
