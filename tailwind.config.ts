import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Design tokens — kept intentionally small. One coherent system.
        ink: {
          900: '#0A0B10',
          800: '#141620',
          700: '#1E212E',
          600: '#2A2E3F',
          400: '#5B6072',
          300: '#8A8F9E',
          200: '#C7CAD3',
          100: '#EEEFF3',
          50:  '#F7F8FA',
        },
        // Brand — Call Centre palette. Primary = orange, deep burnt as accent.
        brand: {
          400: '#FF8A2E',
          500: '#FF7200',
          600: '#E66300',
          700: '#B34D04',
          900: '#66300A',
        },
        // Call-Centre surface tokens — beige tiles, deep-navy modal, fog text.
        surface: {
          dark:   '#0A1526',
          beige:  '#EAE6DD',
          beige2: '#E8E4DB',
          fog:    '#AFC5B5',
          mist:   '#F2F5F8',
        },
        ok:  '#22C55E',   // online (green rim)
        off: '#EF4444',   // offline (red rim)
        warn:'#F59E0B',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(10,11,16,.06), 0 8px 24px rgba(10,11,16,.06)',
        rim: '0 0 0 2px var(--rim-color, transparent)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
      keyframes: {
        // Sponsor composer "+ Add product" CTA pulsing glow — draws the
        // eye to the primary action without touching button opacity.
        'heartbeat-glow': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(255, 114, 0, 0.55)' },
          '50%':      { boxShadow: '0 0 0 12px rgba(255, 114, 0, 0)' },
        },
      },
      animation: {
        'heartbeat-glow': 'heartbeat-glow 1.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
