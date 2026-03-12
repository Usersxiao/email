import { NextRequest, NextResponse } from "next/server";
import { cleanupExpiredEmails, EMAIL_TTL_SECONDS } from "@/lib/cleanup";
import { timingSafeEqual } from "crypto";

/**
 * POST /api/admin/cleanup
 *
 * Triggers cleanup of emails older than EMAIL_TTL_SECONDS.
 * Protected by:
 *   - Vercel cron: Authorization: Bearer <CRON_SECRET> header (auto-added by Vercel)
 *   - Manual call: x-api-key header
 */
export async function POST(request: NextRequest) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await cleanupExpiredEmails();
    return NextResponse.json({
      success: true,
      deleted: result.deleted,
      storageFilesRemoved: result.storageFilesRemoved,
      ttl_seconds: EMAIL_TTL_SECONDS,
    });
  } catch (err) {
    console.error("Cleanup endpoint error:", err);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}

// Also support GET for easy manual browser testing (API key required)
export async function GET(request: NextRequest) {
  return POST(request);
}

function authorize(request: NextRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const apiKey = process.env.API_KEY;

  // Check Vercel cron Authorization header: "Bearer <CRON_SECRET>"
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader) {
      const token = authHeader.replace(/^Bearer\s+/i, "");
      if (
        token.length === cronSecret.length &&
        timingSafeEqual(Buffer.from(token), Buffer.from(cronSecret))
      ) {
        return true;
      }
    }
  }

  // Check API key header (for manual calls)
  if (apiKey) {
    const providedKey = request.headers.get("x-api-key");
    if (
      providedKey &&
      providedKey.length === apiKey.length &&
      timingSafeEqual(Buffer.from(providedKey), Buffer.from(apiKey))
    ) {
      return true;
    }
  }

  return false;
}
