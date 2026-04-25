// ============================================================
//  DATABASE TYPES  –  mirrors supabase/schema.sql exactly
//  These are hand-crafted (no supabase gen required to start).
//  Once your Supabase project is live, replace with:
//    npx supabase gen types typescript --project-id <id> > types/database.ts
// ============================================================

// ─── Enums ───────────────────────────────────────────────────
export type UserRole       = 'student' | 'staff'
export type OrderStatus    = 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled'
export type PaymentStatus  = 'unpaid' | 'paid' | 'refunded' | 'simulated'
export type TokenStatus    = 'active' | 'ready' | 'completed' | 'expired'
export type ItemCategory   = 'meals' | 'snacks' | 'beverages' | 'desserts' | 'combos'

// ─── Row types (what Supabase returns on SELECT) ──────────────

export interface Profile {
  id:          string
  full_name:   string
  email:       string
  role:        UserRole
  avatar_url:  string | null
  phone:       string | null
  created_at:  string
  updated_at:  string
}

export interface MenuItem {
  id:           string
  name:         string
  description:  string
  price:        number
  category:     ItemCategory
  image_url:    string | null
  is_available: boolean
  sort_order:   number
  created_at:   string
  updated_at:   string
}

export interface Order {
  id:              string
  user_id:         string
  status:          OrderStatus
  total_amount:    number
  payment_status:  PaymentStatus
  payment_ref:     string | null
  notes:           string | null
  created_at:      string
  updated_at:      string
}

export interface OrderItem {
  id:            string
  order_id:      string
  menu_item_id:  string
  quantity:      number
  unit_price:    number
  created_at:    string
}

export interface Token {
  id:            string
  order_id:      string
  token_number:  number
  token_date:    string       // ISO date string "YYYY-MM-DD"
  qr_payload:    string       // JSON string
  status:        TokenStatus
  issued_at:     string
  ready_at:      string | null
  completed_at:  string | null
}

// ─── Insert types (what you send on INSERT) ───────────────────

export type ProfileInsert = Omit<Profile, 'created_at' | 'updated_at'>

export type MenuItemInsert = Omit<MenuItem, 'id' | 'created_at' | 'updated_at'> & {
  id?: string
}

export type OrderInsert = Omit<Order, 'id' | 'created_at' | 'updated_at'> & {
  id?: string
}

export type OrderItemInsert = Omit<OrderItem, 'id' | 'created_at'> & {
  id?: string
}

export type TokenInsert = Omit<Token, 'id' | 'issued_at' | 'ready_at' | 'completed_at'> & {
  id?: string
}

// ─── Update types ─────────────────────────────────────────────

export type MenuItemUpdate   = Partial<Omit<MenuItem, 'id' | 'created_at'>>
export type OrderUpdate      = Partial<Omit<Order,    'id' | 'created_at' | 'user_id'>>
export type TokenUpdate      = Partial<Omit<Token,    'id' | 'order_id' | 'issued_at'>>

// ─── Supabase Database shape (for typed client) ───────────────

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row:    Profile
        Insert: ProfileInsert
        Update: Partial<Profile>
      }
      menu_items: {
        Row:    MenuItem
        Insert: MenuItemInsert
        Update: MenuItemUpdate
      }
      orders: {
        Row:    Order
        Insert: OrderInsert
        Update: OrderUpdate
      }
      order_items: {
        Row:    OrderItem
        Insert: OrderItemInsert
        Update: Partial<OrderItem>
      }
      tokens: {
        Row:    Token
        Insert: TokenInsert
        Update: TokenUpdate
      }
    }
    Views:     Record<string, never>
    Functions: {
      next_token_number: {
        Args:    Record<string, never>
        Returns: number
      }
      is_staff: {
        Args:    Record<string, never>
        Returns: boolean
      }
    }
    Enums: {
      user_role:      UserRole
      order_status:   OrderStatus
      payment_status: PaymentStatus
      token_status:   TokenStatus
      item_category:  ItemCategory
    }
  }
}

// ─── Enriched / joined types (used in the UI) ─────────────────

/** Order with its items and the related menu item data */
export interface OrderWithItems extends Order {
  order_items: (OrderItem & {
    menu_item: Pick<MenuItem, 'id' | 'name' | 'image_url'>
  })[]
}

/** Token with the associated order and its items */
export interface TokenWithOrder extends Token {
  order: OrderWithItems & {
    profile: Pick<Profile, 'id' | 'full_name' | 'email'>
  }
}

/** Cart item (client-side only, not in DB) */
export interface CartItem {
  menu_item:  MenuItem
  quantity:   number
}

/** Decoded QR payload stored inside tokens.qr_payload */
export interface QRPayload {
  token_id:      string
  order_id:      string
  token_number:  number
  issued_at:     string
  secret_hash:   string   // sha256(token_id + order_id + SUPABASE_JWT_SECRET)
}
