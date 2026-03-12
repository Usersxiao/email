import { createHmac, timingSafeEqual } from "crypto";

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

/**
 * Verify HMAC-SHA256 signature from Cloudflare Email Worker webhook.
 * The signature is expected in the `x-webhook-signature` header.
 *
 * @param payload - The raw request body string
 * @param signature - The signature from the request header
 * @returns true if signature is valid
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string | null
): boolean {
  if (!WEBHOOK_SECRET) {
    throw new Error("WEBHOOK_SECRET environment variable is not set");
  }
  if (!signature) return false;

  const expectedSignature = createHmac("sha256", WEBHOOK_SECRET)
    .update(payload, "utf-8")
    .digest("hex");

  const sigBuffer = Buffer.from(signature, "utf-8");
  const expectedBuffer = Buffer.from(expectedSignature, "utf-8");

  if (sigBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(sigBuffer, expectedBuffer);
}
