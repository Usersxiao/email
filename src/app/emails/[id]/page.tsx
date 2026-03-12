import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { EmailDetail } from "@/components/EmailDetail";

export default async function EmailDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Verify auth
  const cookieStore = await cookies();
  const apiKey = cookieStore.get("api_key")?.value;
  if (!apiKey || apiKey !== process.env.API_KEY) {
    redirect("/login");
  }

  const { id } = await params;

  // Validate UUID
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    notFound();
  }

  // Fetch email
  const { data: email, error } = await supabase
    .from("emails")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !email) {
    notFound();
  }

  // Fetch attachments
  const { data: attachments } = await supabase
    .from("attachments")
    .select("id, filename, content_type, size, created_at")
    .eq("email_id", id);

  // Mark as read
  if (!email.is_read) {
    await supabase.from("emails").update({ is_read: true }).eq("id", id);
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-muted">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-4">
          <Link
            href="/"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Back to Inbox
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        <EmailDetail
          email={{
            ...email,
            is_read: true,
            attachments: attachments || [],
          }}
        />
      </main>
    </div>
  );
}
