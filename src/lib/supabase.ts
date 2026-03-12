import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Use placeholder strings during build time to prevent build failures.
// Actual operations will fail at runtime if these are not properly set.
const supabaseUrl = process.env.SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "placeholder";

// Server-side Supabase client with service role key (bypasses RLS)
export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabaseServiceRoleKey,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);
