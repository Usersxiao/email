import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  // Validate API Key
  const authError = validateApiKey(request);
  if (authError) return authError;

  const searchParams = request.nextUrl.searchParams;

  // Pagination
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10)));
  const offset = (page - 1) * limit;

  // Build query — select without body fields for performance
  let query = supabase
    .from("emails")
    .select("id, message_id, from_address, from_name, to_address, subject, is_read, received_at, created_at", { count: "exact" });

  // Filters
  const to = searchParams.get("to");
  if (to) query = query.eq("to_address", to);

  const from = searchParams.get("from");
  if (from) query = query.eq("from_address", from);

  const isRead = searchParams.get("is_read");
  if (isRead === "true") query = query.eq("is_read", true);
  else if (isRead === "false") query = query.eq("is_read", false);

  const since = searchParams.get("since");
  if (since) query = query.gte("received_at", since);

  // Search in subject
  const search = searchParams.get("search");
  if (search) query = query.ilike("subject", `%${search}%`);

  // Order and paginate
  query = query
    .order("received_at", { ascending: false })
    .range(offset, offset + limit - 1);

  const { data, error, count } = await query;

  if (error) {
    console.error("Failed to fetch emails:", error);
    return NextResponse.json(
      { error: "Failed to fetch emails" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    emails: data,
    pagination: {
      page,
      limit,
      total: count || 0,
      total_pages: Math.ceil((count || 0) / limit),
    },
  });
}
