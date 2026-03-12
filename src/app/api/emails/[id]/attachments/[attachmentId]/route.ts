import { NextRequest, NextResponse } from "next/server";
import { validateApiKey } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  const authError = validateApiKey(request);
  if (authError) return authError;

  const { id, attachmentId } = await params;

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id) || !uuidRegex.test(attachmentId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  // Fetch attachment metadata
  const { data: attachment, error } = await supabase
    .from("attachments")
    .select("*")
    .eq("id", attachmentId)
    .eq("email_id", id)
    .single();

  if (error || !attachment) {
    return NextResponse.json(
      { error: "Attachment not found" },
      { status: 404 }
    );
  }

  // Download file from storage
  const { data: fileData, error: downloadError } = await supabase.storage
    .from("email-attachments")
    .download(attachment.storage_path);

  if (downloadError || !fileData) {
    return NextResponse.json(
      { error: "Failed to download attachment" },
      { status: 500 }
    );
  }

  const buffer = await fileData.arrayBuffer();

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": attachment.content_type || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(attachment.filename)}"`,
      "Content-Length": String(buffer.byteLength),
    },
  });
}
