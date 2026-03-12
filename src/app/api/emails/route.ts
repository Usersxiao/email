import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/auth";

const WORKER_API_URL = process.env.WORKER_API_URL || "";
const API_KEY = process.env.API_KEY || "";

export async function GET(request: NextRequest) {
  // Validate API Key (supports both header and cookie)
  const authError = validateApiKey(request);
  if (authError) return authError;

  // Forward query params to Worker
  const url = new URL("/api/emails", WORKER_API_URL);
  request.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  const res = await fetch(url.toString(), {
    headers: { "x-api-key": API_KEY },
  });

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
