-- Emails table: stores all received emails
CREATE TABLE IF NOT EXISTS emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id TEXT,
    from_address TEXT NOT NULL,
    from_name TEXT,
    to_address TEXT NOT NULL,
    subject TEXT,
    body_text TEXT,
    body_html TEXT,
    headers JSONB,
    is_read BOOLEAN DEFAULT false,
    received_at TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Attachments table: stores metadata for email attachments
CREATE TABLE IF NOT EXISTS attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email_id UUID NOT NULL REFERENCES emails(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    content_type TEXT,
    size INTEGER,
    storage_path TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for common query patterns
CREATE INDEX idx_emails_received_at ON emails(received_at DESC);
CREATE INDEX idx_emails_to_address ON emails(to_address);
CREATE INDEX idx_emails_from_address ON emails(from_address);
CREATE INDEX idx_emails_is_read ON emails(is_read);
CREATE INDEX idx_attachments_email_id ON attachments(email_id);

-- Create storage bucket for attachments (run via Supabase dashboard or API)
-- INSERT INTO storage.buckets (id, name, public) VALUES ('email-attachments', 'email-attachments', false);

-- Row Level Security (optional, since we use service role key server-side)
ALTER TABLE emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

-- Allow service role full access
CREATE POLICY "Service role full access on emails"
    ON emails FOR ALL
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Service role full access on attachments"
    ON attachments FOR ALL
    USING (true)
    WITH CHECK (true);
