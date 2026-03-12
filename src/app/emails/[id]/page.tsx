import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { workerFetch } from "@/lib/worker-api";
import { EmailDetail } from "@/components/EmailDetail";

interface EmailData {
  id: string;
  message_id: string | null;
  from_address: string;
  from_name: string | null;
  to_address: string;
  subject: string | null;
  body_text: string | null;
  body_html: string | null;
  headers: Record<string, string> | null;
  is_read: boolean;
  received_at: string;
  attachments: {
    id: string;
    filename: string;
    content_type: string;
    size: number;
  }[];
}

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

  let email: EmailData;
  try {
    email = await workerFetch<EmailData>(`/api/emails/${id}`);
  } catch {
    notFound();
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
        <EmailDetail email={email} />
      </main>
    </div>
  );
}
