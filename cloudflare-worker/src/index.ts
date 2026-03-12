import PostalMime, { Email as ParsedEmail } from "postal-mime";

export interface Env {
  DB: D1Database;
  API_KEY: string;
  EMAIL_TTL_SECONDS: string; // default "60"
  ALLOWED_ORIGIN: string; // e.g. https://email-receiver-inky.vercel.app
}

// Maximum email size: 25MB
const MAX_EMAIL_SIZE = 25 * 1024 * 1024;

// ─── Helpers ──────────────────────────────────────────────

function generateId(): string {
  return crypto.randomUUID();
}

function corsHeaders(env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-api-key",
  };
}

function json(data: unknown, status = 200, env?: Env): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(env ? corsHeaders(env) : {}),
    },
  });
}

function unauthorizedResponse(env: Env): Response {
  return json({ error: "Unauthorized" }, 401, env);
}

function validateApiKey(request: Request, env: Env): boolean {
  const key = request.headers.get("x-api-key");
  if (!key || !env.API_KEY) return false;
  return key === env.API_KEY;
}

async function cleanupExpired(db: D1Database, ttl: number): Promise<void> {
  const cutoff = new Date(Date.now() - ttl * 1000).toISOString();
  // Single DELETE with cascade handles attachments too
  await db.prepare("DELETE FROM emails WHERE received_at < ?").bind(cutoff).run();
}

// Keep a fetch-triggered cleanup for API calls (runs ~1% of the time)
async function maybeCleanup(env: Env): Promise<void> {
  const ttl = parseInt(env.EMAIL_TTL_SECONDS || "60", 10);
  if (ttl > 0 && Math.random() < 0.05) {
    await cleanupExpired(env.DB, ttl).catch((err) =>
      console.error("Cleanup error:", err)
    );
  }
}

// ─── Email Handler ──────────────────────────────────────────

async function handleEmail(
  message: ForwardableEmailMessage,
  env: Env
): Promise<void> {
  const rawEmail = await new Response(message.raw).arrayBuffer();

  if (rawEmail.byteLength > MAX_EMAIL_SIZE) {
    message.setReject("Message too large (max 25MB)");
    return;
  }

  const parser = new PostalMime();
  const parsed: ParsedEmail = await parser.parse(rawEmail);

  const id = generateId();
  const now = new Date().toISOString();

  // Insert email
  await env.DB.prepare(
    `INSERT INTO emails (id, message_id, from_address, from_name, to_address, subject, body_text, body_html, headers, received_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      parsed.messageId || null,
      message.from,
      parsed.from?.name || null,
      message.to,
      parsed.subject || null,
      parsed.text || null,
      parsed.html || null,
      JSON.stringify(
        Object.fromEntries(
          (parsed.headers || []).map((h) => [h.key, h.value])
        )
      ),
      now
    )
    .run();

  // Insert attachments
  if (parsed.attachments && parsed.attachments.length > 0) {
    for (const att of parsed.attachments) {
      const attId = generateId();
      const contentBuffer = typeof att.content === "string"
        ? new TextEncoder().encode(att.content)
        : new Uint8Array(att.content);
      const content = uint8ArrayToBase64(contentBuffer);
      await env.DB.prepare(
        `INSERT INTO attachments (id, email_id, filename, content_type, size, content_base64)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
        .bind(
          attId,
          id,
          att.filename || "unnamed",
          att.mimeType || "application/octet-stream",
          contentBuffer.byteLength,
          content
        )
        .run();
    }
  }

  // Lazy cleanup: only run ~1% of the time to save D1 row writes
  const ttl = parseInt(env.EMAIL_TTL_SECONDS || "60", 10);
  if (ttl > 0 && Math.random() < 0.01) {
    await cleanupExpired(env.DB, ttl).catch((err) =>
      console.error("Cleanup error:", err)
    );
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// ─── HTTP API Router ──────────────────────────────────────

async function handleRequest(
  request: Request,
  env: Env
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  // CORS preflight
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(env) });
  }

  // Auth check for all API routes
  if (!validateApiKey(request, env)) {
    return unauthorizedResponse(env);
  }

  // Lazy cleanup on API requests too
  await maybeCleanup(env);

  // GET /api/emails — list emails
  if (path === "/api/emails" && request.method === "GET") {
    return handleListEmails(url, env);
  }

  // GET /api/emails/:id — email detail
  const detailMatch = path.match(/^\/api\/emails\/([a-f0-9-]{36})$/i);
  if (detailMatch && request.method === "GET") {
    return handleGetEmail(detailMatch[1], env);
  }

  // DELETE /api/emails/:id
  if (detailMatch && request.method === "DELETE") {
    return handleDeleteEmail(detailMatch[1], env);
  }

  // GET /api/emails/:id/attachments/:attId
  const attMatch = path.match(
    /^\/api\/emails\/([a-f0-9-]{36})\/attachments\/([a-f0-9-]{36})$/i
  );
  if (attMatch && request.method === "GET") {
    return handleGetAttachment(attMatch[1], attMatch[2], env);
  }

  return json({ error: "Not found" }, 404, env);
}

// ─── API Handlers ──────────────────────────────────────────

async function handleListEmails(
  url: URL,
  env: Env
): Promise<Response> {
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
  const limit = Math.min(
    100,
    Math.max(1, parseInt(url.searchParams.get("limit") || "20", 10))
  );
  const offset = (page - 1) * limit;

  let whereClauses: string[] = [];
  let params: (string | number)[] = [];

  const to = url.searchParams.get("to");
  if (to) {
    whereClauses.push("to_address = ?");
    params.push(to);
  }

  const from = url.searchParams.get("from");
  if (from) {
    whereClauses.push("from_address = ?");
    params.push(from);
  }

  const isRead = url.searchParams.get("is_read");
  if (isRead === "true") {
    whereClauses.push("is_read = 1");
  } else if (isRead === "false") {
    whereClauses.push("is_read = 0");
  }

  const since = url.searchParams.get("since");
  if (since) {
    whereClauses.push("received_at >= ?");
    params.push(since);
  }

  const search = url.searchParams.get("search");
  if (search) {
    whereClauses.push("subject LIKE ?");
    params.push(`%${search}%`);
  }

  const whereStr =
    whereClauses.length > 0 ? "WHERE " + whereClauses.join(" AND ") : "";

  // Count
  const countResult = await env.DB.prepare(
    `SELECT COUNT(*) as total FROM emails ${whereStr}`
  )
    .bind(...params)
    .first<{ total: number }>();
  const total = countResult?.total || 0;

  // Fetch
  const rows = await env.DB.prepare(
    `SELECT id, message_id, from_address, from_name, to_address, subject, is_read, received_at, created_at
     FROM emails ${whereStr}
     ORDER BY received_at DESC
     LIMIT ? OFFSET ?`
  )
    .bind(...params, limit, offset)
    .all();

  return json(
    {
      emails: (rows.results || []).map((r: Record<string, unknown>) => ({
        ...r,
        is_read: r.is_read === 1 || r.is_read === true,
      })),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    },
    200,
    env
  );
}

async function handleGetEmail(
  id: string,
  env: Env
): Promise<Response> {
  const email = await env.DB.prepare(
    "SELECT * FROM emails WHERE id = ?"
  )
    .bind(id)
    .first();

  if (!email) {
    return json({ error: "Email not found" }, 404, env);
  }

  // Fetch attachments (without content_base64 for listing)
  const atts = await env.DB.prepare(
    "SELECT id, filename, content_type, size, created_at FROM attachments WHERE email_id = ?"
  )
    .bind(id)
    .all();

  // Mark as read
  if (!email.is_read) {
    await env.DB.prepare(
      "UPDATE emails SET is_read = 1 WHERE id = ?"
    )
      .bind(id)
      .run();
  }

  // Parse headers from JSON string
  let headers = {};
  try {
    headers = JSON.parse((email.headers as string) || "{}");
  } catch {
    // ignore
  }

  return json(
    {
      ...email,
      headers,
      is_read: true,
      attachments: atts.results || [],
    },
    200,
    env
  );
}

async function handleDeleteEmail(
  id: string,
  env: Env
): Promise<Response> {
  await env.DB.prepare("DELETE FROM attachments WHERE email_id = ?")
    .bind(id)
    .run();
  const result = await env.DB.prepare("DELETE FROM emails WHERE id = ?")
    .bind(id)
    .run();

  if (result.meta.changes === 0) {
    return json({ error: "Email not found" }, 404, env);
  }

  return json({ success: true }, 200, env);
}

async function handleGetAttachment(
  emailId: string,
  attId: string,
  env: Env
): Promise<Response> {
  const att = await env.DB.prepare(
    "SELECT * FROM attachments WHERE id = ? AND email_id = ?"
  )
    .bind(attId, emailId)
    .first();

  if (!att) {
    return json({ error: "Attachment not found" }, 404, env);
  }

  // Decode base64 to binary
  const binary = atob(att.content_base64 as string);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Response(bytes, {
    headers: {
      "Content-Type": (att.content_type as string) || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(att.filename as string)}"`,
      "Content-Length": String(bytes.byteLength),
      ...corsHeaders(env),
    },
  });
}

// ─── Export ──────────────────────────────────────────────

export default {
  async email(
    message: ForwardableEmailMessage,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<void> {
    await handleEmail(message, env);
  },

  async fetch(
    request: Request,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<Response> {
    return handleRequest(request, env);
  },
};
