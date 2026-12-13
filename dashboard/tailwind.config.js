/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: {
          ground: '#F8FAFC',
          subtle: '#F1F5F9',
          hairline: '#E2E8F0',
          strong: '#CBD5E1',
        },
        ink: {
          primary: '#0F172A',
          secondary: '#475569',
        },
        civic: {
          cobalt: '#1D4ED8',
          cobaltTint: '#EFF6FF',
          cobaltBorder: '#BFDBFE',
          high: '#991B1B',
          highSoft: '#FEF2F2',
          mid: '#92400E',
          midSoft: '#FFFBEB',
          low: '#065F46',
          lowSoft: '#ECFDF5',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
