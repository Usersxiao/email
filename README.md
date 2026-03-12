# Email Receiver

A self-hosted email receiving system built with **Cloudflare Email Routing**, **Next.js** (Vercel), and **Supabase**.

## Architecture

```
Internet → MX → Cloudflare Email Routing → Email Worker → Webhook → Vercel API → Supabase
                                                                                     ↓
                                                        Web Dashboard ← REST API ← PostgreSQL
```

## Features

- **Catch-all email receiving** — any address at your domain
- **REST API** — list, read, delete emails with API Key auth
- **Web Dashboard** — minimal inbox UI with search and pagination
- **Attachment support** — stored in Supabase Storage
- **Security** — HMAC webhook verification, HTML sanitization, timing-safe auth

## Quick Start

### 1. Supabase Setup

1. Create a project at [supabase.com](https://supabase.com)
2. Run the SQL migration in `supabase/migrations/001_create_tables.sql` via the SQL Editor
3. Create a Storage bucket named `email-attachments` (private)
4. Copy the project URL and service role key

### 2. Generate Secrets

```bash
# API Key (for REST API and dashboard login)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Webhook Secret (shared between CF Worker and Vercel)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Configure Environment

```bash
cp .env.local.example .env.local
# Edit .env.local with your values
```

### 4. Deploy Next.js to Vercel

```bash
npm install
npm run build     # verify locally
vercel deploy     # or connect via Git
```

Set environment variables in Vercel dashboard:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `API_KEY`
- `WEBHOOK_SECRET`
- `CRON_SECRET`
- `EMAIL_TTL_SECONDS` (default: `60`)

### 5. Deploy Cloudflare Email Worker

```bash
cd cloudflare-worker
npm install
wrangler secret put WEBHOOK_URL    # https://your-app.vercel.app/api/webhook/email
wrangler secret put WEBHOOK_SECRET # same as Vercel's WEBHOOK_SECRET
wrangler deploy
```

### 6. Configure Cloudflare Email Routing

1. Go to Cloudflare Dashboard → Your Domain → Email → Email Routing
2. Enable Email Routing (MX records are auto-configured)
3. Go to **Email Workers** tab → create a route:
   - Match: `*` (catch-all)
   - Action: Send to Worker → `email-worker`

## REST API

All API endpoints require `x-api-key` header.

### List Emails
```
GET /api/emails?page=1&limit=20&is_read=false&search=keyword&to=user@example.com&from=sender@example.com&since=2024-01-01
```

### Get Email Detail
```
GET /api/emails/:id
```

### Delete Email
```
DELETE /api/emails/:id
```

### Download Attachment
```
GET /api/emails/:id/attachments/:attachmentId
```

## Project Structure

```
├── cloudflare-worker/          # Cloudflare Email Worker
│   ├── src/index.ts            # Email event handler
│   └── wrangler.toml
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── webhook/email/  # Webhook receiver
│   │   │   ├── emails/         # REST API
│   │   │   └── auth/           # Login/logout
│   │   ├── emails/[id]/        # Email detail page
│   │   ├── login/              # Login page
│   │   └── page.tsx            # Inbox dashboard
│   ├── components/             # UI components
│   ├── lib/                    # Utilities (auth, supabase, webhook)
│   └── middleware.ts           # Route protection
└── supabase/migrations/        # Database schema
```

## Tech Stack

| Component | Technology |
|---|---|
| Email Reception | Cloudflare Email Routing + Workers |
| Backend/Frontend | Next.js 14+ (App Router, TypeScript) |
| Hosting | Vercel |
| Database | Supabase PostgreSQL |
| Storage | Supabase Storage |
| UI | Tailwind CSS |

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
