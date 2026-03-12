"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface Attachment {
  id: string;
  filename: string;
  content_type: string;
  size: number;
}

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
  attachments: Attachment[];
}

export function EmailDetail({ email }: { email: EmailData }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const [showHeaders, setShowHeaders] = useState(false);

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this email?")) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/emails/${email.id}`, {
        method: "DELETE",
        headers: {
          "x-api-key": document.cookie
            .split("; ")
            .find((c) => c.startsWith("api_key="))
            ?.split("=")[1] || "",
        },
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setDeleting(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-xl font-bold break-words">
            {email.subject || "(No Subject)"}
          </h1>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="px-3 py-1.5 text-sm bg-destructive text-white rounded hover:opacity-90 disabled:opacity-50 flex-shrink-0"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
        </div>

        <div className="mt-3 space-y-1 text-sm">
          <p>
            <span className="text-muted-foreground">From:</span>{" "}
            <span className="font-medium">
              {email.from_name ? `${email.from_name} <${email.from_address}>` : email.from_address}
            </span>
          </p>
          <p>
            <span className="text-muted-foreground">To:</span>{" "}
            {email.to_address}
          </p>
          <p>
            <span className="text-muted-foreground">Date:</span>{" "}
            {new Date(email.received_at).toLocaleString()}
          </p>
          {email.message_id && (
            <p>
              <span className="text-muted-foreground">Message-ID:</span>{" "}
              <span className="font-mono text-xs break-all">{email.message_id}</span>
            </p>
          )}
        </div>

        {/* Toggle headers */}
        {email.headers && Object.keys(email.headers).length > 0 && (
          <div className="mt-2">
            <button
              onClick={() => setShowHeaders(!showHeaders)}
              className="text-xs text-primary hover:underline"
            >
              {showHeaders ? "Hide headers" : "Show headers"}
            </button>
            {showHeaders && (
              <pre className="mt-2 p-3 bg-muted rounded text-xs overflow-x-auto max-h-60 overflow-y-auto border border-border">
                {Object.entries(email.headers)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join("\n")}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Attachments */}
      {email.attachments.length > 0 && (
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-muted-foreground mb-2">
            📎 Attachments ({email.attachments.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {email.attachments.map((att) => (
              <a
                key={att.id}
                href={`/api/emails/${email.id}/attachments/${att.id}`}
                className="flex items-center gap-2 px-3 py-2 bg-muted border border-border rounded-md hover:bg-border transition-colors text-sm"
                download
              >
                <span className="truncate max-w-48">{att.filename}</span>
                <span className="text-xs text-muted-foreground flex-shrink-0">
                  ({formatSize(att.size)})
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Email body */}
      <div className="border border-border rounded-lg overflow-hidden">
        {email.body_html ? (
          <iframe
            srcDoc={email.body_html}
            sandbox="allow-same-origin"
            className="w-full min-h-[400px] bg-white"
            title="Email content"
            onLoad={(e) => {
              // Auto-resize iframe to fit content
              const iframe = e.target as HTMLIFrameElement;
              if (iframe.contentDocument) {
                iframe.style.height =
                  iframe.contentDocument.body.scrollHeight + 20 + "px";
              }
            }}
          />
        ) : email.body_text ? (
          <pre className="p-4 text-sm whitespace-pre-wrap break-words font-sans">
            {email.body_text}
          </pre>
        ) : (
          <p className="p-4 text-muted-foreground italic">
            No content available
          </p>
        )}
      </div>
    </div>
  );
}
