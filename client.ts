// lib/supabase/client.ts
// Use this in Client Components ("use client") and browser-side code.
// Creates a singleton so we don't open multiple connections.

import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'

let client: ReturnType<typeof createBrowserClient<Database>> | undefined

export function getSupabaseBrowserClient() {
  if (client) return client

  client = createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  return client
}

// Convenience alias – most components just do:
//   const supabase = createClient()
export const createClient = getSupabaseBrowserClient
