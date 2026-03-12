import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { workerFetch } from "@/lib/worker-api";
import { EmailList } from "@/components/EmailList";

interface SearchParams {
  page?: string;
  search?: string;
  to?: string;
  is_read?: string;
}

interface Email {
  id: string;
  message_id: string | null;
  from_address: string;
  from_name: string | null;
  to_address: string;
  subject: string | null;
  is_read: boolean;
  received_at: string;
}

interface EmailListResponse {
  emails: Email[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  // Verify auth (middleware handles redirect, this is defense-in-depth)
  const cookieStore = await cookies();
  const apiKey = cookieStore.get("api_key")?.value;
  if (!apiKey || apiKey !== process.env.API_KEY) {
    redirect("/login");
  }

  const params = await searchParams;
  const page = Math.max(1, parseInt(params.page || "1", 10));

  // Build query params for Worker API
  const queryParams: Record<string, string> = {
    page: String(page),
    limit: "20",
  };
  if (params.to) queryParams.to = params.to;
  if (params.is_read) queryParams.is_read = params.is_read;
  if (params.search) queryParams.search = params.search;

  let emails: Email[] = [];
  let total = 0;
  let totalPages = 0;

  try {
    const data = await workerFetch<EmailListResponse>("/api/emails", {
      params: queryParams,
    });
    emails = data.emails;
    total = data.pagination.total;
    totalPages = data.pagination.total_pages;
  } catch (err) {
    console.error("Failed to fetch emails from Worker:", err);
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-muted">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold">📬 Inbox</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              {total} emails
            </span>
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* Search bar */}
        <form className="mb-6 flex gap-2">
          <input
            type="text"
            name="search"
            placeholder="Search by subject..."
            defaultValue={params.search || ""}
            className="flex-1 px-4 py-2 border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <select
            name="is_read"
            defaultValue={params.is_read || ""}
            className="px-3 py-2 border border-border rounded-md bg-background text-foreground"
          >
            <option value="">All</option>
            <option value="false">Unread</option>
            <option value="true">Read</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:opacity-90"
          >
            Search
          </button>
        </form>

        {/* Email list */}
        <EmailList emails={emails || []} />

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-2">
            {page > 1 && (
              <a
                href={`/?page=${page - 1}${params.search ? `&search=${encodeURIComponent(params.search)}` : ""}${params.is_read ? `&is_read=${params.is_read}` : ""}`}
                className="px-3 py-1 border border-border rounded hover:bg-muted"
              >
                ← Prev
              </a>
            )}
            <span className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            {page < totalPages && (
              <a
                href={`/?page=${page + 1}${params.search ? `&search=${encodeURIComponent(params.search)}` : ""}${params.is_read ? `&is_read=${params.is_read}` : ""}`}
                className="px-3 py-1 border border-border rounded hover:bg-muted"
              >
                Next →
              </a>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
