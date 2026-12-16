import type { Config } from 'tailwindcss';

// BubbleRush palette: vibrant blue, electric purple, aqua, tasteful neon accents.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          blue: {
            50: '#eef6ff',
            100: '#d9eaff',
            200: '#bcdaff',
            300: '#8ec3ff',
            400: '#59a1ff',
            500: '#2f7bff',
            600: '#1a5cf5',
            700: '#1447e1',
            800: '#173bb6',
            900: '#19368f',
            950: '#142257',
          },
          purple: {
            50: '#f6f3ff',
            100: '#ede8ff',
            200: '#ddd4ff',
            300: '#c4b1ff',
            400: '#a685ff',
            500: '#8b55fd',
            600: '#7c33f5',
            700: '#6d21e1',
            800: '#5b1cbd',
            900: '#4b199a',
            950: '#2e0d69',
          },
          aqua: {
            50: '#ecfeff',
            100: '#cefbfe',
            200: '#a3f4fc',
            300: '#64e9f8',
            400: '#1fd3ed',
            500: '#03b6d3',
            600: '#0691b1',
            700: '#0c738f',
            800: '#135d74',
            900: '#144d62',
            950: '#073243',
          },
          neon: {
            pink: '#ff4fd8',
            lime: '#b6ff3b',
            yellow: '#ffe14f',
          },
          ink: '#0b1030',
        },
      },
      fontFamily: {
        display: ['"Baloo 2"', 'ui-rounded', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(31, 211, 237, 0.45)',
        'glow-purple': '0 0 28px rgba(139, 85, 253, 0.5)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #1a5cf5 0%, #7c33f5 55%, #03b6d3 100%)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-12px)' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
