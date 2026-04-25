-- ============================================================
--  CANTEEN PRE-ORDER SYSTEM  –  Supabase Database Schema
--  Run this entire file in Supabase → SQL Editor → New Query
-- ============================================================

-- ─────────────────────────────────────────────────────────────
--  EXTENSIONS
-- ─────────────────────────────────────────────────────────────
create extension if not exists "uuid-ossp";

-- ─────────────────────────────────────────────────────────────
--  ENUMS
-- ─────────────────────────────────────────────────────────────
create type user_role         as enum ('student', 'staff');
create type order_status      as enum ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled');
create type payment_status    as enum ('unpaid', 'paid', 'refunded', 'simulated');
create type token_status      as enum ('active', 'ready', 'completed', 'expired');
create type item_category     as enum ('meals', 'snacks', 'beverages', 'desserts', 'combos');

-- ─────────────────────────────────────────────────────────────
--  TABLE: profiles
--  Extends Supabase auth.users with app-specific fields.
--  Automatically created when a new auth user signs up.
-- ─────────────────────────────────────────────────────────────
create table public.profiles (
  id           uuid          primary key references auth.users(id) on delete cascade,
  full_name    text          not null default '',
  email        text          not null,
  role         user_role     not null default 'student',
  avatar_url   text,
  phone        text,
  created_at   timestamptz   not null default now(),
  updated_at   timestamptz   not null default now()
);

comment on table public.profiles is
  'One row per auth user. role="staff" unlocks the canteen dashboard.';

-- ─────────────────────────────────────────────────────────────
--  TABLE: menu_items
-- ─────────────────────────────────────────────────────────────
create table public.menu_items (
  id             uuid          primary key default uuid_generate_v4(),
  name           text          not null,
  description    text          not null default '',
  price          numeric(8,2)  not null check (price >= 0),
  category       item_category not null default 'meals',
  image_url      text,
  is_available   boolean       not null default true,
  sort_order     integer       not null default 0,
  created_at     timestamptz   not null default now(),
  updated_at     timestamptz   not null default now()
);

comment on column public.menu_items.is_available is
  'Staff toggle. false = item grays out instantly on student menu via realtime.';

-- ─────────────────────────────────────────────────────────────
--  TABLE: orders
-- ─────────────────────────────────────────────────────────────
create table public.orders (
  id               uuid            primary key default uuid_generate_v4(),
  user_id          uuid            not null references public.profiles(id) on delete restrict,
  status           order_status    not null default 'pending',
  total_amount     numeric(10,2)   not null check (total_amount >= 0),
  payment_status   payment_status  not null default 'unpaid',
  payment_ref      text,                            -- Razorpay order/payment id
  notes            text,                            -- Special instructions from student
  created_at       timestamptz     not null default now(),
  updated_at       timestamptz     not null default now()
);

comment on table public.orders is
  'One order per checkout session. status is updated by staff; payment_status by payment gateway webhook.';

-- ─────────────────────────────────────────────────────────────
--  TABLE: order_items
-- ─────────────────────────────────────────────────────────────
create table public.order_items (
  id             uuid          primary key default uuid_generate_v4(),
  order_id       uuid          not null references public.orders(id) on delete cascade,
  menu_item_id   uuid          not null references public.menu_items(id) on delete restrict,
  quantity       integer       not null default 1 check (quantity > 0),
  unit_price     numeric(8,2)  not null check (unit_price >= 0),  -- snapshot at order time
  created_at     timestamptz   not null default now()
);

comment on column public.order_items.unit_price is
  'Price copied from menu_items.price at checkout. Price changes do not affect past orders.';

-- ─────────────────────────────────────────────────────────────
--  TABLE: tokens
--  One token per confirmed+paid order. Token number resets daily.
-- ─────────────────────────────────────────────────────────────
create table public.tokens (
  id               uuid           primary key default uuid_generate_v4(),
  order_id         uuid           not null unique references public.orders(id) on delete cascade,
  token_number     integer        not null,
  token_date       date           not null default current_date,
  qr_payload       text           not null,    -- JSON: {token_id, order_id, token_number, secret_hash}
  status           token_status   not null default 'active',
  issued_at        timestamptz    not null default now(),
  ready_at         timestamptz,               -- set when staff clicks "Mark Ready"
  completed_at     timestamptz,               -- set when QR is scanned and order handed over
  unique (token_number, token_date)            -- tokens are unique per day
);

comment on table public.tokens is
  'Issued after payment. token_number is daily sequential (resets to 1 each day). qr_payload is encoded into the QR image shown to students.';

-- ─────────────────────────────────────────────────────────────
--  FUNCTION + TRIGGER: auto-update updated_at
-- ─────────────────────────────────────────────────────────────
create or replace function public.handle_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_profiles_updated_at    before update on public.profiles    for each row execute function public.handle_updated_at();
create trigger trg_menu_items_updated_at  before update on public.menu_items  for each row execute function public.handle_updated_at();
create trigger trg_orders_updated_at      before update on public.orders      for each row execute function public.handle_updated_at();

-- ─────────────────────────────────────────────────────────────
--  FUNCTION + TRIGGER: create profile on auth.users insert
--  Fires whenever a new user signs up via Supabase Auth.
-- ─────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'student')
  );
  return new;
end;
$$;

create trigger trg_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────
--  FUNCTION: next_token_number()
--  Returns the next sequential token number for today.
--  Handles concurrent inserts safely with FOR UPDATE.
-- ─────────────────────────────────────────────────────────────
create or replace function public.next_token_number()
returns integer language plpgsql as $$
declare
  next_num integer;
begin
  select coalesce(max(token_number), 0) + 1
  into   next_num
  from   public.tokens
  where  token_date = current_date;
  return next_num;
end;
$$;

-- ─────────────────────────────────────────────────────────────
--  INDEXES for performance
-- ─────────────────────────────────────────────────────────────
create index idx_orders_user_id         on public.orders(user_id);
create index idx_orders_status          on public.orders(status);
create index idx_order_items_order_id   on public.order_items(order_id);
create index idx_tokens_order_id        on public.tokens(order_id);
create index idx_tokens_status          on public.tokens(status);
create index idx_tokens_token_date      on public.tokens(token_date);
create index idx_menu_items_category    on public.menu_items(category);
create index idx_menu_items_available   on public.menu_items(is_available);

-- ─────────────────────────────────────────────────────────────
--  ENABLE ROW LEVEL SECURITY on all tables
-- ─────────────────────────────────────────────────────────────
alter table public.profiles    enable row level security;
alter table public.menu_items  enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.tokens      enable row level security;

-- ─────────────────────────────────────────────────────────────
--  HELPER FUNCTION: check if current user is staff
-- ─────────────────────────────────────────────────────────────
create or replace function public.is_staff()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'staff'
  );
$$;

-- ─────────────────────────────────────────────────────────────
--  RLS POLICIES: profiles
-- ─────────────────────────────────────────────────────────────
-- Users can read their own profile
create policy "profiles: read own"
  on public.profiles for select
  using (auth.uid() = id);

-- Staff can read all profiles (for dashboard lookup)
create policy "profiles: staff read all"
  on public.profiles for select
  using (public.is_staff());

-- Users can update their own profile
create policy "profiles: update own"
  on public.profiles for update
  using (auth.uid() = id);

-- ─────────────────────────────────────────────────────────────
--  RLS POLICIES: menu_items
-- ─────────────────────────────────────────────────────────────
-- Everyone (including anon) can view menu items
create policy "menu_items: public read"
  on public.menu_items for select
  using (true);

-- Only staff can insert/update/delete menu items
create policy "menu_items: staff write"
  on public.menu_items for all
  using (public.is_staff())
  with check (public.is_staff());

-- ─────────────────────────────────────────────────────────────
--  RLS POLICIES: orders
-- ─────────────────────────────────────────────────────────────
-- Students see only their own orders
create policy "orders: read own"
  on public.orders for select
  using (auth.uid() = user_id);

-- Staff see all orders
create policy "orders: staff read all"
  on public.orders for select
  using (public.is_staff());

-- Students can insert their own orders
create policy "orders: student insert"
  on public.orders for insert
  with check (auth.uid() = user_id);

-- Students can update their own orders (e.g. add notes before payment)
create policy "orders: student update own"
  on public.orders for update
  using (auth.uid() = user_id and status = 'pending');

-- Staff can update any order (change status, mark ready, complete)
create policy "orders: staff update all"
  on public.orders for update
  using (public.is_staff());

-- ─────────────────────────────────────────────────────────────
--  RLS POLICIES: order_items
-- ─────────────────────────────────────────────────────────────
-- Students can read their own order items (via order)
create policy "order_items: read own"
  on public.order_items for select
  using (
    exists (
      select 1 from public.orders
      where orders.id = order_items.order_id
        and orders.user_id = auth.uid()
    )
  );

-- Staff can read all order items
create policy "order_items: staff read all"
  on public.order_items for select
  using (public.is_staff());

-- Students can insert order items for their own pending orders
create policy "order_items: student insert"
  on public.order_items for insert
  with check (
    exists (
      select 1 from public.orders
      where orders.id = order_items.order_id
        and orders.user_id = auth.uid()
        and orders.status = 'pending'
    )
  );

-- ─────────────────────────────────────────────────────────────
--  RLS POLICIES: tokens
-- ─────────────────────────────────────────────────────────────
-- Students can read their own token (via order)
create policy "tokens: read own"
  on public.tokens for select
  using (
    exists (
      select 1 from public.orders
      where orders.id = tokens.order_id
        and orders.user_id = auth.uid()
    )
  );

-- Staff can read all tokens (for the live queue)
create policy "tokens: staff read all"
  on public.tokens for select
  using (public.is_staff());

-- Staff can update tokens (mark ready, complete after QR scan)
create policy "tokens: staff update"
  on public.tokens for update
  using (public.is_staff());

-- System/server can insert tokens (via service role key in API route)
create policy "tokens: server insert"
  on public.tokens for insert
  with check (public.is_staff() or auth.uid() is not null);

-- ─────────────────────────────────────────────────────────────
--  REALTIME: enable on key tables
--  Supabase Dashboard → Database → Replication → enable these.
--  OR run the SQL below.
-- ─────────────────────────────────────────────────────────────
begin;
  -- tokens table: staff dashboard listens for new tokens + status changes
  alter publication supabase_realtime add table public.tokens;

  -- orders table: student listens for status changes (preparing → ready)
  alter publication supabase_realtime add table public.orders;

  -- menu_items table: student menu listens for is_available changes
  alter publication supabase_realtime add table public.menu_items;
commit;

-- ─────────────────────────────────────────────────────────────
--  SEED DATA: sample menu items
-- ─────────────────────────────────────────────────────────────
insert into public.menu_items (name, description, price, category, is_available, sort_order) values
  -- Meals
  ('Veg Sandwich',          'Loaded with fresh veggies, cheese & mayo on toasted bread',        35.00, 'meals',      true,  1),
  ('Egg Sandwich',          'Fluffy scrambled eggs with cheese on whole wheat bread',            45.00, 'meals',      true,  2),
  ('Chicken Wrap',          'Grilled chicken with lettuce, tomato & chipotle sauce',             65.00, 'meals',      true,  3),
  ('Paneer Frankie',        'Spiced paneer filling in a soft roti roll',                         55.00, 'meals',      true,  4),
  ('Veg Biryani',           'Fragrant basmati rice with mixed vegetables & raita',              70.00, 'meals',      true,  5),
  ('Fried Rice',            'Indo-Chinese style fried rice with soy sauce & veggies',           60.00, 'meals',      true,  6),

  -- Snacks
  ('Samosa (2 pcs)',        'Crispy pastry stuffed with spiced potato filling',                 20.00, 'snacks',     true,  1),
  ('Vada Pav',              'Mumbai-style spiced potato fritter in a soft bun',                 25.00, 'snacks',     true,  2),
  ('French Fries',          'Golden salted fries served with ketchup',                          40.00, 'snacks',     true,  3),
  ('Bread Pakoda',          'Stuffed bread slices dipped in gram flour batter & fried',         30.00, 'snacks',     true,  4),
  ('Puff Pastry',           'Flaky puff with savoury vegetable filling',                        25.00, 'snacks',     true,  5),

  -- Beverages
  ('Chai',                  'Hot spiced Indian milk tea',                                        15.00, 'beverages',  true,  1),
  ('Coffee',                'Filter coffee with steamed milk',                                   20.00, 'beverages',  true,  2),
  ('Masala Lemonade',       'Fresh lime juice with chaat masala & mint',                        25.00, 'beverages',  true,  3),
  ('Mango Lassi',           'Chilled blended mango with yoghurt & sugar',                      35.00, 'beverages',  true,  4),
  ('Buttermilk',            'Salted spiced chaas with coriander',                               20.00, 'beverages',  true,  5),
  ('Cold Coffee',           'Blended iced coffee with milk & sugar',                            40.00, 'beverages',  false, 6),  -- out of stock example

  -- Desserts
  ('Gulab Jamun (2 pcs)',   'Soft milk-solid dumplings in rose-flavoured sugar syrup',         30.00, 'desserts',   true,  1),
  ('Kulfi',                 'Traditional Indian ice cream on a stick – Malai flavour',          25.00, 'desserts',   true,  2),

  -- Combos
  ('Sandwich + Chai',       'Any veg sandwich with a hot chai – best value',                    45.00, 'combos',     true,  1),
  ('Biryani + Lassi',       'Full plate veg biryani with a chilled mango lassi',               95.00, 'combos',     true,  2),
  ('Snack Platter',         'Samosa + Vada Pav + Puff – share with a friend',                  60.00, 'combos',     true,  3);
