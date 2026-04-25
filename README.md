# CampusEats — Canteen Pre-Order System

A token-based food pre-ordering web app for college canteens.
Built with **Next.js 14**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **Supabase**.

---

## Project Structure

```
canteen-app/
├── supabase/
│   └── schema.sql            ← Run this in Supabase SQL Editor FIRST
├── types/
│   └── database.ts           ← All TypeScript types (tables, enums, joined types)
├── lib/
│   ├── supabase/
│   │   ├── client.ts         ← Browser Supabase client (Client Components)
│   │   └── server.ts         ← Server Supabase client + service-role client
│   └── utils.ts              ← cn(), formatCurrency(), QR helpers, etc.
├── middleware.ts              ← Session refresh + role-based routing
├── .env.example              ← Copy → .env.local and fill in values
├── package.json
└── tailwind.config.ts
```

---

## Step 1 — Supabase Setup

### 1.1 Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → New project
2. Choose a region close to your college (e.g. Mumbai / Singapore)
3. Set a strong database password — save it

### 1.2 Run the schema

1. Open your project → **SQL Editor** → **New Query**
2. Paste the entire contents of `supabase/schema.sql`
3. Click **Run** — all tables, policies, functions, triggers, and seed data will be created

### 1.3 Enable Realtime

The schema enables realtime at the end of the SQL file, but verify:

1. Go to **Database** → **Replication**
2. Confirm `tokens`, `orders`, and `menu_items` are listed under your publication

### 1.4 Configure Auth

1. Go to **Authentication** → **Providers** → enable **Email**
2. Go to **Authentication** → **URL Configuration**:
   - Site URL: `http://localhost:3000` (development)
   - Redirect URLs: add `http://localhost:3000/auth/callback`

### 1.5 Get your API keys

1. Go to **Settings** → **API**
2. Copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role secret** key → `SUPABASE_SERVICE_ROLE_KEY`

---

## Step 2 — Local Development Setup

```bash
# 1. Create Next.js app (in parent dir of this folder)
npx create-next-app@latest canteen-app --typescript --tailwind --app --src-dir=false --import-alias="@/*"

# 2. Install all dependencies
npm install @supabase/supabase-js @supabase/ssr framer-motion qrcode.react html5-qrcode lucide-react clsx tailwind-merge date-fns sonner

# 3. Copy env file and fill in your Supabase keys
cp .env.example .env.local
# then edit .env.local with your actual keys

# 4. Start dev server
npm run dev
```

---

## Key Technical Decisions

### Why Supabase?
- **Realtime subscriptions** out of the box — no websocket server to manage
- **Row Level Security** means DB-enforced access control (students can't see other students' orders)
- **Supabase Auth** handles JWT sessions with Next.js middleware seamlessly
- **Free tier** is generous enough for a college canteen

### Why @supabase/ssr?
The `@supabase/ssr` package handles cookie-based auth in Next.js App Router correctly — it works in both Server Components and Client Components, and the middleware refreshes the session on every request so tokens never silently expire.

### Realtime Strategy
| Event | Table watched | Who listens |
|---|---|---|
| New order arrives | `tokens` INSERT | Staff dashboard |
| Order status changes | `orders` UPDATE | Student order page |
| Item toggled in/out of stock | `menu_items` UPDATE | Student menu |
| Token marked ready | `tokens` UPDATE | Student order page |

### Token Number Logic
Tokens use a daily sequential number (Token #1, #2 … #99) rather than a UUID, so staff can call out "Token 42 is ready!" The `next_token_number()` SQL function handles this safely. Numbers reset to #1 each calendar day via the `token_date = current_date` column.

### QR Code Security
The QR payload contains a `secret_hash` derived from the token ID, order ID, and a server-side secret (`QR_SECRET` env var). When staff scan a QR, the API route re-derives the hash and compares it — forged QR codes are rejected.

---

## User Roles

| Role | How to set | What they see |
|---|---|---|
| `student` | Default on signup | `/menu`, `/cart`, `/checkout`, `/order/:id`, `/token/:id` |
| `staff` | Set manually in Supabase Dashboard → Table Editor → profiles → edit role | `/dashboard`, `/scanner`, `/inventory` |

> **To promote a user to staff**: In Supabase Dashboard → Table Editor → `profiles` → find the row → change `role` to `staff`.
> In production you'd build an admin UI for this.

---

## Next Steps (Steps 2–6)

- [ ] **Step 2** — Auth pages (`/login`, `/register`) + `app/auth/callback/route.ts`
- [ ] **Step 3** — Student menu (`/menu`) — grid, search, cart drawer, realtime availability
- [ ] **Step 4** — Checkout + token generation (`/checkout`, `/order/[id]`, API route)
- [ ] **Step 5** — Staff dashboard (`/dashboard`) — live queue, inventory toggles
- [ ] **Step 6** — QR scanner (`/scanner`) — camera scan, token verification, order completion
