import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#12284C',
          700: '#1B3A6B',
          600: '#234C8A',
          50: '#F3F6FB',
        },
        brand: {
          DEFAULT: '#1F5FBF',
          dark: '#184C9B',
          50: '#EAF1FC',
        },
        canvas: '#EEF2F8',
        ink: '#1B2430',
        muted: '#6B7280',
        success: { DEFAULT: '#1B8A4B', 50: '#E7F5EC' },
        warn: { DEFAULT: '#B7791F', 50: '#FCF3E3' },
        danger: { DEFAULT: '#C0392B', 50: '#FBEAE8' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(18, 40, 76, 0.06), 0 1px 3px rgba(18, 40, 76, 0.04)',
        pop: '0 12px 32px rgba(18, 40, 76, 0.18)',
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

export default config;
