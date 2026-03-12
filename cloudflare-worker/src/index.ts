import PostalMime, { Email as ParsedEmail } from "postal-mime";

export interface Env {
  WEBHOOK_URL: string;
  WEBHOOK_SECRET: string;
}

// Maximum email size: 25MB
const MAX_EMAIL_SIZE = 25 * 1024 * 1024;

/**
 * Compute HMAC-SHA256 signature using Web Crypto API (available in Workers).
 */
async function computeHmac(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Convert an email attachment to base64 string.
 */
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export default {
  async email(
    message: ForwardableEmailMessage,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<void> {
    // Read raw email
    const rawEmail = await new Response(message.raw).arrayBuffer();

    // Check size limit
    if (rawEmail.byteLength > MAX_EMAIL_SIZE) {
      message.setReject("Message too large (max 25MB)");
      return;
    }

    // Parse email using postal-mime
    const parser = new PostalMime();
    const parsed: ParsedEmail = await parser.parse(rawEmail);

    // Build webhook payload
    const payload = {
      message_id: parsed.messageId || null,
      from_address: message.from,
      from_name: parsed.from?.name || null,
      to_address: message.to,
      subject: parsed.subject || null,
      body_text: parsed.text || null,
      body_html: parsed.html || null,
      headers: Object.fromEntries(
        (parsed.headers || []).map((h) => [h.key, h.value])
      ),
      attachments: (parsed.attachments || []).map((att) => ({
        filename: att.filename || "unnamed",
        content_type: att.mimeType || "application/octet-stream",
        size: att.content.byteLength,
        content_base64: uint8ArrayToBase64(new Uint8Array(att.content)),
      })),
      received_at: new Date().toISOString(),
    };

    const payloadString = JSON.stringify(payload);

    // Compute HMAC-SHA256 signature
    const signature = await computeHmac(env.WEBHOOK_SECRET, payloadString);

    // Send to Vercel webhook
    const response = await fetch(env.WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Signature": signature,
      },
      body: payloadString,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(
        `Webhook failed: ${response.status} ${response.statusText}`,
        errorText
      );
      // Don't reject the email — it's already received by Cloudflare
      // Rejecting would cause a bounce, which is undesirable
    }
  },
};
