/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/renderer/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ck3: {
          bg: '#0f1117',
          surface: '#161922',
          panel: '#1c202c',
          elevated: '#232838',
          border: '#2d3448',
          gold: '#d4af37',
          'gold-dim': '#9e8228',
          'gold-bright': '#f0cc5c',
          text: '#e8e6e3',
          muted: '#9ca3af',
          danger: '#ef4444',
          success: '#22c55e',
          warning: '#f59e0b',
          info: '#3b82f6',
        },
      },
      fontFamily: {
        sans: ['"Microsoft YaHei UI"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"Cascadia Code"', 'Consolas', '"Courier New"', 'monospace'],
      },
    },
  },
  plugins: [],
};
