/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Montserrat', 'Inter', 'system-ui', 'sans-serif'],
        editorial: ['Lora', 'Georgia', 'serif'],
      },
      colors: { paper: '#faf7f2', line: '#e7e0d4' },
    },
  },
  plugins: [],
};
