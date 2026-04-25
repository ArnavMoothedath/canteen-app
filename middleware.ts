// middleware.ts  (project root – runs on every matched request)
// Responsibilities:
//   1. Refresh the Supabase session cookie on every request
//   2. Redirect unauthenticated users to /login
//   3. Redirect staff users away from student routes (and vice versa)
//   4. Redirect authenticated users away from /login and /register

import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database'

// ─── Route groups ────────────────────────────────────────────
const PUBLIC_ROUTES   = ['/', '/login', '/register', '/menu']   // accessible without auth
const STUDENT_ROUTES  = ['/cart', '/checkout', '/order', '/orders', '/token']
const STAFF_ROUTES    = ['/dashboard', '/scanner', '/inventory']

function startsWithAny(pathname: string, routes: string[]) {
  return routes.some(r => pathname === r || pathname.startsWith(r + '/'))
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  let response = NextResponse.next({ request })

  // ── 1. Create a Supabase client that can read/write cookies ──
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          // Write cookies back to both the request and the response
          // so the refreshed session is available downstream.
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // ── 2. Refresh session (must be called before any auth checks) ──
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // ── 3. Allow public routes through ──────────────────────────
  if (startsWithAny(pathname, PUBLIC_ROUTES)) {
    // If already logged in and hitting /login or /register, redirect home
    if (user && (pathname === '/login' || pathname === '/register')) {
      const role = user.user_metadata?.role ?? 'student'
      const dest  = role === 'staff' ? '/dashboard' : '/menu'
      return NextResponse.redirect(new URL(dest, request.url))
    }
    return response
  }

  // ── 4. Unauthenticated user hitting a protected route ────────
  if (!user) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // ── 5. Role-based access control ────────────────────────────
  // Fetch role from DB (user_metadata may be stale after role changes)
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const role = profile?.role ?? 'student'

  // Staff trying to access student-only routes → send to dashboard
  if (role === 'staff' && startsWithAny(pathname, STUDENT_ROUTES)) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Students trying to access staff-only routes → send to menu
  if (role === 'student' && startsWithAny(pathname, STAFF_ROUTES)) {
    return NextResponse.redirect(new URL('/menu', request.url))
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths EXCEPT:
     * - _next/static  (Next.js build output)
     * - _next/image   (image optimisation)
     * - favicon.ico
     * - public folder assets (images, fonts, etc.)
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
}
