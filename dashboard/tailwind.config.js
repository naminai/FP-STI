/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        stone: {
          ground: '#F7F6F2',
          hairline: '#E5E2DC',
        },
        ink: {
          primary: '#111827',
          secondary: '#4B5563',
        },
        civic: {
          teal: '#0F766E',
          tealSoft: '#CCFBF1',
          high: '#B91C1C',
          highSoft: '#FEE2E2',
          mid: '#B45309',
          midSoft: '#FEF3C7',
          low: '#047857',
          lowSoft: '#D1FAE5',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
