import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      // ── Brand palette ──────────────────────────────────────
      colors: {
        brand: {
          50:  '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          300: '#FDBA74',
          400: '#FB923C',
          500: '#F97316',   // primary orange
          600: '#EA580C',
          700: '#C2410C',
          800: '#9A3412',
          900: '#7C2D12',
        },
        surface: {
          DEFAULT: '#FAFAF9',
          card:    '#FFFFFF',
          muted:   '#F5F5F4',
        },
      },

      // ── Typography ─────────────────────────────────────────
      fontFamily: {
        sans:    ['var(--font-geist-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-syne)',        'system-ui', 'sans-serif'],
        mono:    ['var(--font-geist-mono)',  'monospace'],
      },

      // ── Animations ─────────────────────────────────────────
      keyframes: {
        'slide-up': {
          from: { transform: 'translateY(100%)', opacity: '0' },
          to:   { transform: 'translateY(0)',     opacity: '1' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        'scale-in': {
          from: { transform: 'scale(0.95)', opacity: '0' },
          to:   { transform: 'scale(1)',     opacity: '1' },
        },
        'ping-once': {
          '0%':   { transform: 'scale(1)',    opacity: '1' },
          '75%':  { transform: 'scale(1.4)', opacity: '0' },
          '100%': { transform: 'scale(1.4)', opacity: '0' },
        },
        'shimmer': {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition:  '200% 0' },
        },
      },
      animation: {
        'slide-up':  'slide-up 0.35s cubic-bezier(0.32, 0.72, 0, 1)',
        'fade-in':   'fade-in  0.25s ease-out',
        'scale-in':  'scale-in 0.2s ease-out',
        'ping-once': 'ping-once 0.7s ease-out forwards',
        'shimmer':   'shimmer 1.8s linear infinite',
      },

      // ── Border radius ──────────────────────────────────────
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },

      // ── Box shadow ─────────────────────────────────────────
      boxShadow: {
        'card':  '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
        'float': '0 8px 24px rgba(0,0,0,0.10), 0 2px 6px rgba(0,0,0,0.06)',
        'brand': '0 4px 14px rgba(249,115,22,0.35)',
      },

      // ── Safe area (for mobile notch/home bar) ──────────────
      spacing: {
        'safe-top':    'env(safe-area-inset-top)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
      },
    },
  },
  plugins: [],
}

export default config
