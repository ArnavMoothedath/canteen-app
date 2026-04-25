// lib/utils.ts
// Shared utility functions used across the app.

import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { QRPayload } from '@/types/database'

// ─── Tailwind class helper ────────────────────────────────────
/**
 * Merge Tailwind classes without conflicts.
 * Usage: cn('p-4', isActive && 'bg-brand-500', className)
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ─── Currency formatting ──────────────────────────────────────
/**
 * Format a number as Indian Rupees.
 * formatCurrency(45) → "₹45.00"
 */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style:    'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(amount)
}

// ─── Date helpers ─────────────────────────────────────────────
/**
 * Format a Supabase timestamp to a readable time.
 * "2024-07-15T13:45:00Z" → "1:45 PM"
 */
export function formatTime(isoString: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour:   'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(isoString))
}

/**
 * How long ago? Returns "2 min ago", "just now", etc.
 */
export function timeAgo(isoString: string): string {
  const seconds = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000)
  if (seconds < 60)  return 'just now'
  if (seconds < 120) return '1 min ago'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  return formatTime(isoString)
}

// ─── QR payload helpers ───────────────────────────────────────
/**
 * Build the JSON string stored in tokens.qr_payload.
 * Called server-side in the token creation API route.
 */
export function buildQRPayload(params: {
  token_id:     string
  order_id:     string
  token_number: number
  issued_at:    string
  secret:       string        // QR_SECRET env var
}): string {
  // Simple HMAC-style hash: sha256(token_id + order_id + secret)
  // In production use crypto.subtle or the 'crypto' Node module.
  const raw = `${params.token_id}:${params.order_id}:${params.secret}`
  // For now we base64-encode a combined string; replace with real hash in prod.
  const secret_hash = btoa(raw).slice(0, 32)

  const payload: QRPayload = {
    token_id:     params.token_id,
    order_id:     params.order_id,
    token_number: params.token_number,
    issued_at:    params.issued_at,
    secret_hash,
  }
  return JSON.stringify(payload)
}

/**
 * Parse and validate a scanned QR string.
 * Returns the payload if valid, throws if malformed.
 */
export function parseQRPayload(raw: string): QRPayload {
  try {
    const payload = JSON.parse(raw) as QRPayload
    if (!payload.token_id || !payload.order_id || !payload.token_number) {
      throw new Error('Missing required fields in QR payload')
    }
    return payload
  } catch {
    throw new Error('Invalid QR code – could not parse payload')
  }
}

// ─── Token display ────────────────────────────────────────────
/**
 * Zero-pad token number for display.
 * padToken(7) → "#007"
 */
export function padToken(n: number): string {
  return `#${String(n).padStart(3, '0')}`
}

// ─── Order status helpers ─────────────────────────────────────
export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending:   'Order Placed',
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  ready:     'Ready for Pickup',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const ORDER_STATUS_COLOR: Record<string, string> = {
  pending:   'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100   text-blue-800',
  preparing: 'bg-orange-100 text-orange-800',
  ready:     'bg-green-100  text-green-800',
  completed: 'bg-gray-100   text-gray-600',
  cancelled: 'bg-red-100    text-red-800',
}
