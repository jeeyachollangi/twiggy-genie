/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#FFF7ED',
          100: '#FFEDD5',
          200: '#FED7AA',
          500: '#F97316',
          600: '#E85D04',
          700: '#C2410C',
        },
        surface: {
          bg: '#FAF8F5',
          card: '#FFFFFF',
          muted: '#F3EFEA',
        },
        ink: {
          DEFAULT: '#1F1B18',
          secondary: '#5C534A',
          muted: '#8C8177',
        },
      },
      boxShadow: {
        card: '0 2px 10px rgba(31, 27, 24, 0.05)',
        elevated: '0 10px 30px rgba(31, 27, 24, 0.09)',
      },
    },
  },
  plugins: [],
};
