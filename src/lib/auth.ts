import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";

const API_KEY = process.env.API_KEY;

/**
 * Timing-safe comparison of two strings to prevent timing attacks.
 */
function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  return timingSafeEqual(bufA, bufB);
}

/**
 * Validate API Key from request header `x-api-key`.
 * Returns null if valid, or a 401 NextResponse if invalid.
 */
export function validateApiKey(
  request: NextRequest
): NextResponse | null {
  if (!API_KEY) {
    return NextResponse.json(
      { error: "Server misconfiguration: API_KEY not set" },
      { status: 500 }
    );
  }

  const providedKey = request.headers.get("x-api-key");
  if (!providedKey || !safeCompare(providedKey, API_KEY)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return null; // valid
}

/**
 * Validate API Key from cookie (for web dashboard).
 * Returns null if valid, or a redirect/error response if invalid.
 */
export function validateApiKeyCookie(
  request: NextRequest
): boolean {
  if (!API_KEY) return false;
  const cookieKey = request.cookies.get("api_key")?.value;
  if (!cookieKey) return false;
  return safeCompare(cookieKey, API_KEY);
}
