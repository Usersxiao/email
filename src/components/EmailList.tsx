import Link from "next/link";

interface Email {
  id: string;
  from_address: string;
  from_name: string | null;
  to_address: string;
  subject: string | null;
  is_read: boolean;
  received_at: string;
}

export function EmailList({ emails }: { emails: Email[] }) {
  if (emails.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p className="text-lg">No emails found</p>
        <p className="text-sm mt-1">Incoming emails will appear here</p>
      </div>
    );
  }

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      {emails.map((email, index) => (
        <Link
          key={email.id}
          href={`/emails/${email.id}`}
          className={`block px-4 py-3 hover:bg-muted transition-colors ${
            index < emails.length - 1 ? "border-b border-border" : ""
          } ${!email.is_read ? "bg-blue-50 dark:bg-blue-950/20" : ""}`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                {!email.is_read && (
                  <span className="w-2 h-2 bg-primary rounded-full flex-shrink-0" />
                )}
                <span
                  className={`text-sm truncate ${
                    !email.is_read ? "font-semibold" : ""
                  }`}
                >
                  {email.from_name || email.from_address}
                </span>
              </div>
              <p
                className={`text-sm truncate mt-0.5 ${
                  !email.is_read
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                {email.subject || "(No Subject)"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                To: {email.to_address}
              </p>
            </div>
            <time className="text-xs text-muted-foreground flex-shrink-0 mt-0.5">
              {formatDate(email.received_at)}
            </time>
          </div>
        </Link>
      ))}
    </div>
  );
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);

  if (diffHours < 24) {
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (diffHours < 24 * 7) {
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}
