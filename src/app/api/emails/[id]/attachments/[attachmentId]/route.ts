import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, validateApiKeyCookie } from "@/lib/auth";

const WORKER_API_URL = process.env.WORKER_API_URL || "";
const API_KEY = process.env.API_KEY || "";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  // Accept both API key header and cookie auth (for dashboard)
  const headerAuth = validateApiKey(request);
  const cookieAuth = validateApiKeyCookie(request);
  if (headerAuth && !cookieAuth) return headerAuth;

  const { id, attachmentId } = await params;

  const res = await fetch(
    `${WORKER_API_URL}/api/emails/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`,
    { headers: { "x-api-key": API_KEY } }
  );

  if (!res.ok) {
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  }

  const buffer = await res.arrayBuffer();
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "application/octet-stream",
      "Content-Disposition": res.headers.get("Content-Disposition") || "attachment",
      "Content-Length": String(buffer.byteLength),
    },
  });
}
