import { NextRequest, NextResponse } from "next/server";
import { validateApiKey, validateApiKeyCookie } from "@/lib/auth";

const WORKER_API_URL = process.env.WORKER_API_URL || "";
const API_KEY = process.env.API_KEY || "";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = validateApiKey(request);
  if (authError) return authError;

  const { id } = await params;
  const res = await fetch(`${WORKER_API_URL}/api/emails/${encodeURIComponent(id)}`, {
    headers: { "x-api-key": API_KEY },
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Accept both API key header and cookie auth (for dashboard delete)
  const headerAuth = validateApiKey(request);
  const cookieAuth = validateApiKeyCookie(request);
  if (headerAuth && !cookieAuth) return headerAuth;

  const { id } = await params;
  const res = await fetch(`${WORKER_API_URL}/api/emails/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "x-api-key": API_KEY },
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
