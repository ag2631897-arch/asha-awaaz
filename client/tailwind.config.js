/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#FFFFFF',
        surface: '#F4F7F6',
        ink: '#111827',
        primary: { DEFAULT: '#0F766E', dark: '#115E59', light: '#CCFBF1' },
        success: '#15803D',
        warnbg: '#FEF3C7',
        warntext: '#78350F',
        dangerbg: '#FEE2E2',
        dangertext: '#7F1D1D',
        line: '#CBD5E1',
        muted: '#475569',
      },
      fontFamily: {
        sans: [
          '"Noto Sans Devanagari"',
          '"Noto Sans"',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Nirmala UI"',
          'Mangal',
          'sans-serif',
        ],
      },
      fontSize: {
        body: ['18px', '1.5'],
        value: ['22px', '1.4'],
        head: ['26px', '1.3'],
      },
      minHeight: { touch: '56px' },
      minWidth: { touch: '56px' },
      maxWidth: { app: '480px', wide: '720px' },
      keyframes: {
        pulsering: {
          '0%': { transform: 'scale(1)', opacity: '0.6' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
      },
      animation: {
        pulsering: 'pulsering 1.4s ease-out infinite',
      },
    },
  },
  plugins: [],
};
