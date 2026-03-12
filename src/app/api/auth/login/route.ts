import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";

export async function POST(request: NextRequest) {
  const API_KEY = process.env.API_KEY;
  if (!API_KEY) {
    return NextResponse.json(
      { error: "Server misconfiguration" },
      { status: 500 }
    );
  }

  const formData = await request.formData();
  const key = formData.get("api_key") as string;

  if (!key || key.length !== API_KEY.length) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  const valid = timingSafeEqual(
    Buffer.from(key, "utf-8"),
    Buffer.from(API_KEY, "utf-8")
  );

  if (!valid) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  // Set API key cookie (httpOnly, secure, sameSite strict)
  const response = NextResponse.json({ success: true });
  response.cookies.set("api_key", key, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });

  return response;
}
