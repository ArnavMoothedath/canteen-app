// lib/supabase/server.ts
// Use this in Server Components, Route Handlers, and Server Actions.
// Creates a fresh client per request using Next.js cookies().

import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database'

/**
 * Standard server client – respects the logged-in user's session.
 * Use in Server Components and Route Handlers for user-scoped queries.
 */
export async function createServerSupabaseClient() {
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options)
            })
          } catch {
            // setAll called from a Server Component – safe to ignore.
            // The middleware will refresh the session.
          }
        },
      },
    }
  )
}

/**
 * Admin / service-role client – bypasses RLS entirely.
 * Use ONLY in trusted server-side code (Route Handlers, cron jobs).
 * NEVER expose SUPABASE_SERVICE_ROLE_KEY to the browser.
 */
export function createServiceRoleClient() {
  // Lazy import to avoid accidental bundling in client code
  const { createClient } = require('@supabase/supabase-js')

  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )
}
