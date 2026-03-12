# Plan: Cloudflare + Vercel Email Receiving System

## TL;DR
Build a catch-all email receiving system using **Cloudflare Email Routing + Email Worker** to receive emails, forward them via webhook to a **Vercel Next.js** app, and store in **Supabase PostgreSQL**. Provides both REST API and a simple Web dashboard for managing received emails, protected by API Key authentication.

## Architecture

```
Internet → MX Records → Cloudflare Email Routing → Cloudflare Email Worker
                                                          ↓
                                                    Parse email (from, to, subject, body, attachments)
                                                          ↓
                                                    POST webhook (with shared secret)
                                                          ↓
                                                    Vercel API: POST /api/webhook/email
                                                          ↓
                                                    Store in Supabase (PostgreSQL + Storage)
                                                          ↓
                                     Vercel Next.js ← REST API + Web Dashboard (API Key auth)
```

## Tech Stack
| Component | Technology | Rationale |
|---|---|---|
| Email Reception | Cloudflare Email Routing + Worker | Free, native custom domain support |
| Backend/Frontend | Next.js 14+ (App Router, TypeScript) | Vercel native support, best ecosystem |
| Database | Supabase PostgreSQL (free 500MB) | Vercel can access directly, full-featured |
| Attachment Storage | Supabase Storage (free 1GB) | Co-located with DB, simplified management |
| Authentication | API Key + Webhook HMAC-SHA256 | Simple and reliable for single-user system |
| UI | Tailwind CSS | Rapid development for minimal Dashboard |

## Project Structure
```
d:\Dev\Python\Email\
├── cloudflare-worker/          # Cloudflare Email Worker
│   ├── src/
│   │   └── index.ts            # Email Worker: parse + forward
│   ├── wrangler.toml           # Wrangler config
│   ├── package.json
│   └── tsconfig.json
├── src/                        # Next.js App (Vercel)
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx            # Dashboard: inbox list
│   │   ├── emails/
│   │   │   └── [id]/
│   │   │       └── page.tsx    # Email detail page
│   │   └── api/
│   │       ├── webhook/
│   │       │   └── email/
│   │       │       └── route.ts  # POST: receive from CF Worker
│   │       └── emails/
│   │           ├── route.ts      # GET: list emails
│   │           └── [id]/
│   │               └── route.ts  # GET/DELETE: single email
│   ├── lib/
│   │   ├── supabase.ts         # Supabase client
│   │   ├── auth.ts             # API Key validation middleware
│   │   └── webhook.ts          # Webhook signature verification
│   └── components/
│       ├── EmailList.tsx
│       └── EmailDetail.tsx
├── supabase/
│   └── migrations/
│       └── 001_create_tables.sql
├── package.json
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
├── .env.local.example
└── README.md
```

## Database Schema (Supabase)

### Table: `emails`
- `id` UUID PRIMARY KEY DEFAULT gen_random_uuid()
- `message_id` TEXT (original Message-ID header)
- `from_address` TEXT NOT NULL
- `from_name` TEXT
- `to_address` TEXT NOT NULL
- `subject` TEXT
- `body_text` TEXT
- `body_html` TEXT
- `headers` JSONB
- `is_read` BOOLEAN DEFAULT false
- `received_at` TIMESTAMPTZ DEFAULT now()
- `created_at` TIMESTAMPTZ DEFAULT now()

### Table: `attachments`
- `id` UUID PRIMARY KEY DEFAULT gen_random_uuid()
- `email_id` UUID REFERENCES emails(id) ON DELETE CASCADE
- `filename` TEXT NOT NULL
- `content_type` TEXT
- `size` INTEGER
- `storage_path` TEXT NOT NULL
- `created_at` TIMESTAMPTZ DEFAULT now()

### Indexes
- `idx_emails_received_at` ON emails(received_at DESC)
- `idx_emails_to_address` ON emails(to_address)
- `idx_emails_is_read` ON emails(is_read)
- `idx_attachments_email_id` ON attachments(email_id)

## Steps

### Phase 1: Infrastructure Setup (manual, prerequisite)
1. **Create Supabase project** — get project URL + anon key + service role key
2. **Run database migration** — create `emails` and `attachments` tables with indexes
3. **Create Supabase Storage bucket** — `email-attachments` (private)
4. **Generate secrets** — API Key for REST API, Webhook Secret for CF→Vercel HMAC

### Phase 2: Cloudflare Email Worker
5. **Initialize Cloudflare Worker project** — `cloudflare-worker/` with wrangler, TypeScript
6. **Implement Email Worker** (`src/index.ts`):
   - Use `email` event handler (Cloudflare Email Workers API)
   - Parse email using `postal-mime` library (lightweight, works in Workers)
   - Extract: from, to, subject, text body, HTML body, headers, attachments
   - Compute HMAC-SHA256 signature of payload using shared secret
   - POST JSON payload + signature header to Vercel webhook endpoint
   - Handle errors: log and optionally reject/bounce
7. **Configure wrangler.toml** — bind secrets (WEBHOOK_URL, WEBHOOK_SECRET)

### Phase 3: Vercel Next.js App — API Layer
8. **Initialize Next.js project** — App Router, TypeScript, Tailwind CSS
9. **Setup Supabase client** (`src/lib/supabase.ts`) — server-side client with service role key
10. **Implement auth middleware** (`src/lib/auth.ts`) — API Key validation via `x-api-key` header
11. **Implement webhook verification** (`src/lib/webhook.ts`) — HMAC-SHA256 signature check
12. **Implement webhook endpoint** (`POST /api/webhook/email`):
    - Verify HMAC signature (reject if invalid)
    - Validate & sanitize payload (prevent XSS in stored HTML)
    - Store email in `emails` table
    - Store attachments in Supabase Storage + `attachments` table
    - Return 200 OK
13. **Implement email list API** (`GET /api/emails`):
    - API Key auth required
    - Pagination (cursor-based or offset)
    - Query filters: `to`, `from`, `is_read`, `since`
    - Return JSON with email list (without body for performance)
14. **Implement email detail API** (`GET /api/emails/[id]`):
    - API Key auth required
    - Return full email with body + attachment metadata
    - Auto-mark as read
15. **Implement email delete API** (`DELETE /api/emails/[id]`):
    - API Key auth required
    - Delete email + cascade attachments (DB + Storage)

### Phase 4: Vercel Next.js App — Web Dashboard
16. **Implement layout** (`src/app/layout.tsx`) — minimal Tailwind layout with navigation
17. **Implement inbox page** (`src/app/page.tsx`):
    - Server component, fetch emails from Supabase directly
    - List view: from, to, subject, date, read/unread indicator
    - Pagination controls
    - Simple API Key login (stored in cookie/session)
18. **Implement email detail page** (`src/app/emails/[id]/page.tsx`):
    - Show full email: headers, text/HTML body (sandboxed iframe for HTML)
    - Download attachments
    - Delete button
19. **Implement UI components** (`EmailList.tsx`, `EmailDetail.tsx`)

### Phase 5: Cloudflare DNS & Deployment
20. **Configure Cloudflare Email Routing**:
    - Enable Email Routing in Cloudflare dashboard
    - Set catch-all rule → route to Email Worker
    - MX records auto-configured by Cloudflare
21. **Deploy Cloudflare Worker** — `wrangler deploy`, set secrets via `wrangler secret put`
22. **Deploy to Vercel** — connect Git repo, set environment variables
23. **Set environment variables on Vercel**:
    - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
    - `API_KEY` (for REST API auth)
    - `WEBHOOK_SECRET` (shared with CF Worker)

### Phase 6: Security Hardening
24. **HTML sanitization** — use `DOMPurify` (server-side via `isomorphic-dompurify`) to sanitize stored HTML emails before rendering
25. **Rate limiting** — add basic rate limiting on webhook endpoint (via Vercel Edge middleware or simple in-memory counter)
26. **Email size limit** — reject emails > 25MB in CF Worker
27. **CORS** — restrict API CORS to known origins only

## Environment Variables
```
# Vercel (.env.local)
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
API_KEY=your-generated-api-key
WEBHOOK_SECRET=your-generated-webhook-secret

# Cloudflare Worker (wrangler secrets)
WEBHOOK_URL=https://your-app.vercel.app/api/webhook/email
WEBHOOK_SECRET=your-generated-webhook-secret  # same as above
```

## Key Decisions
- **TypeScript** over Python — Cloudflare Workers only support JS/TS, unified language reduces maintenance cost
- **Supabase** over Cloudflare D1 — D1 is only accessible from Workers; Vercel can't connect directly, would need extra API layer
- **Webhook pattern** (CF Worker → Vercel) over direct DB access — CF Workers don't support direct TCP to PostgreSQL; HTTP webhook is the standard pattern
- **postal-mime** for email parsing — lightweight, compatible with Workers runtime (no Node.js dependencies)
- **Server Components** for Dashboard — no Supabase credentials exposed to client-side
- **API Key in header** over OAuth — simpler for API-first use case, sufficient for single-user system
- **Supabase Storage** for attachments — co-located with DB, free 1GB, simpler than R2 cross-service access

## Verification
1. **Unit test webhook signature** — test HMAC verification with valid/invalid signatures
2. **Send test email** — send from external email to `test@yourdomain.com`, verify it appears in Supabase
3. **API test** — curl `GET /api/emails` with valid/invalid API key, verify auth works
4. **API test** — curl `GET /api/emails/[id]`, verify full email returned and marked read
5. **API test** — curl `DELETE /api/emails/[id]`, verify deletion cascades
6. **Dashboard test** — open web dashboard, verify inbox loads, click email, verify detail view
7. **Security test** — send webhook without signature, verify 401 rejected
8. **Security test** — send XSS payload in email body, verify sanitized on render
9. **Attachment test** — send email with attachment, verify stored and downloadable
