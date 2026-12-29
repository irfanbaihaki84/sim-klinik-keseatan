/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        clinic: {
          50: '#F0FAF8',
          100: '#DCF2EE',
          200: '#B8E5DD',
          500: '#12948B',
          600: '#0F7F77',
          700: '#0B6E68',
          800: '#095A55',
          900: '#084C48',
          950: '#053330',
        },
      },
    },
  },
  plugins: [],
};
