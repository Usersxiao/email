import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/webhook";
import { supabase } from "@/lib/supabase";
import { cleanupExpiredEmails } from "@/lib/cleanup";
import sanitizeHtml from "sanitize-html";

// Maximum payload size: 25MB
const MAX_PAYLOAD_SIZE = 25 * 1024 * 1024;

interface AttachmentPayload {
  filename: string;
  content_type: string;
  size: number;
  content_base64: string;
}

interface EmailPayload {
  message_id: string | null;
  from_address: string;
  from_name: string | null;
  to_address: string;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  headers: Record<string, string>;
  attachments: AttachmentPayload[];
  received_at: string;
}

export async function POST(request: NextRequest) {
  // Check content length
  const contentLength = request.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > MAX_PAYLOAD_SIZE) {
    return NextResponse.json(
      { error: "Payload too large" },
      { status: 413 }
    );
  }

  // Read body
  const body = await request.text();

  // Verify webhook signature
  const signature = request.headers.get("x-webhook-signature");
  if (!verifyWebhookSignature(body, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 401 }
    );
  }

  // Parse payload
  let payload: EmailPayload;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  // Validate required fields
  if (!payload.from_address || !payload.to_address) {
    return NextResponse.json(
      { error: "Missing required fields: from_address, to_address" },
      { status: 400 }
    );
  }

  // Sanitize HTML body to prevent stored XSS
  const sanitizedHtml = payload.body_html
    ? sanitizeHtml(payload.body_html, {
        allowedTags: [
          "p", "br", "div", "span", "a", "b", "i", "u", "strong", "em",
          "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
          "table", "thead", "tbody", "tr", "th", "td",
          "img", "blockquote", "pre", "code", "hr",
        ],
        allowedAttributes: {
          a: ["href", "title", "target"],
          img: ["src", "alt", "title", "width", "height"],
          td: ["colspan", "rowspan"],
          th: ["colspan", "rowspan"],
          "*": ["class", "style"],
        },
      })
    : null;

  // Insert email into database
  const { data: email, error: emailError } = await supabase
    .from("emails")
    .insert({
      message_id: payload.message_id,
      from_address: payload.from_address,
      from_name: payload.from_name,
      to_address: payload.to_address,
      subject: payload.subject,
      body_text: payload.body_text,
      body_html: sanitizedHtml,
      headers: payload.headers,
      received_at: payload.received_at || new Date().toISOString(),
    })
    .select("id")
    .single();

  if (emailError) {
    console.error("Failed to insert email:", emailError);
    return NextResponse.json(
      { error: "Failed to store email" },
      { status: 500 }
    );
  }

  // Store attachments
  if (payload.attachments && payload.attachments.length > 0) {
    for (const att of payload.attachments) {
      // Decode base64 to binary
      const binaryData = Buffer.from(att.content_base64, "base64");

      // Upload to Supabase Storage
      const storagePath = `${email.id}/${att.filename}`;
      const { error: storageError } = await supabase.storage
        .from("email-attachments")
        .upload(storagePath, binaryData, {
          contentType: att.content_type,
          upsert: false,
        });

      if (storageError) {
        console.error("Failed to upload attachment:", storageError);
        continue; // Skip this attachment but don't fail the whole email
      }

      // Insert attachment metadata
      const { error: attError } = await supabase.from("attachments").insert({
        email_id: email.id,
        filename: att.filename,
        content_type: att.content_type,
        size: att.size,
        storage_path: storagePath,
      });

      if (attError) {
        console.error("Failed to insert attachment metadata:", attError);
      }
    }
  }

  // Lazy cleanup: fire-and-forget, do not block the response
  cleanupExpiredEmails().catch((err) =>
    console.error("Background cleanup error:", err)
  );

  return NextResponse.json({ success: true, id: email.id }, { status: 200 });
}
