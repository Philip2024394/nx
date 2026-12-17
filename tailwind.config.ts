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
        brand: {
          500: '#4F46E5', // indigo — primary action
          600: '#4338CA',
          400: '#6366F1',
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
    },
  },
  plugins: [],
};

export default config;
