import { supabase } from "./supabase";

// Email TTL in seconds — configurable via env, default 60s
export const EMAIL_TTL_SECONDS = parseInt(
  process.env.EMAIL_TTL_SECONDS || "60",
  10
);

export interface CleanupResult {
  deleted: number;
  storageFilesRemoved: number;
}

/**
 * Delete all emails (and their storage attachments) older than EMAIL_TTL_SECONDS.
 * Returns the number of emails deleted.
 */
export async function cleanupExpiredEmails(): Promise<CleanupResult> {
  const cutoff = new Date(
    Date.now() - EMAIL_TTL_SECONDS * 1000
  ).toISOString();

  // Find expired email IDs
  const { data: expiredEmails, error: fetchError } = await supabase
    .from("emails")
    .select("id")
    .lt("received_at", cutoff);

  if (fetchError) {
    console.error("Cleanup: failed to query expired emails:", fetchError);
    throw fetchError;
  }

  if (!expiredEmails || expiredEmails.length === 0) {
    return { deleted: 0, storageFilesRemoved: 0 };
  }

  const emailIds = expiredEmails.map((e) => e.id);

  // Find attachment storage paths for those emails
  const { data: attachments } = await supabase
    .from("attachments")
    .select("storage_path")
    .in("email_id", emailIds);

  // Delete files from Supabase Storage
  let storageFilesRemoved = 0;
  if (attachments && attachments.length > 0) {
    const paths = attachments.map((a) => a.storage_path);
    const { error: storageError } = await supabase.storage
      .from("email-attachments")
      .remove(paths);
    if (!storageError) {
      storageFilesRemoved = paths.length;
    } else {
      console.error("Cleanup: storage removal error:", storageError);
    }
  }

  // Delete email records (cascades to attachments table rows)
  const { error: deleteError } = await supabase
    .from("emails")
    .delete()
    .lt("received_at", cutoff);

  if (deleteError) {
    console.error("Cleanup: failed to delete expired emails:", deleteError);
    throw deleteError;
  }

  return { deleted: emailIds.length, storageFilesRemoved };
}
