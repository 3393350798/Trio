/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: {
          925: '#0b1120',
          950: '#060a14',
        },
      },
    },
  },
  plugins: [],
};
