import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = validateApiKey(request);
  if (authError) return authError;

  const { id } = await params;

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    return NextResponse.json({ error: "Invalid email ID" }, { status: 400 });
  }

  // Fetch email
  const { data: email, error } = await supabase
    .from("emails")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !email) {
    return NextResponse.json({ error: "Email not found" }, { status: 404 });
  }

  // Fetch attachments
  const { data: attachments } = await supabase
    .from("attachments")
    .select("id, filename, content_type, size, storage_path, created_at")
    .eq("email_id", id);

  // Mark as read if not already
  if (!email.is_read) {
    await supabase.from("emails").update({ is_read: true }).eq("id", id);
  }

  return NextResponse.json({
    ...email,
    is_read: true,
    attachments: attachments || [],
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = validateApiKey(request);
  if (authError) return authError;

  const { id } = await params;

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    return NextResponse.json({ error: "Invalid email ID" }, { status: 400 });
  }

  // Fetch attachments to clean up storage
  const { data: attachments } = await supabase
    .from("attachments")
    .select("storage_path")
    .eq("email_id", id);

  // Delete attachment files from storage
  if (attachments && attachments.length > 0) {
    const paths = attachments.map((a) => a.storage_path);
    await supabase.storage.from("email-attachments").remove(paths);
  }

  // Delete email (cascades to attachments table via FK)
  const { error } = await supabase.from("emails").delete().eq("id", id);

  if (error) {
    console.error("Failed to delete email:", error);
    return NextResponse.json(
      { error: "Failed to delete email" },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
