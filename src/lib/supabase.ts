import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type AnySupabaseClient = SupabaseClient<any, "public", any>;

let serverClient: AnySupabaseClient | null = null;
let browserClient: AnySupabaseClient | null = null;

/**
 * Server-only Supabase client using the SERVICE_ROLE key.
 * NEVER import this file into client components (guarded below).
 */
export function getSupabaseAdmin(): AnySupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("getSupabaseAdmin() must only be called on the server.");
  }
  if (!serverClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error(
        "Supabase server credentials missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
      );
    }
    serverClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return serverClient;
}

/**
 * Browser-safe Supabase client using the public ANON key.
 * Used exclusively for Realtime subscriptions on public.notifications.
 */
export function getSupabaseBrowser(): AnySupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (!browserClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return null;
    browserClient = createClient(url, anonKey, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return browserClient;
}
