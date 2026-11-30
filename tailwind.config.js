/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#0b1324",
          900: "#0f1b33",
          800: "#15223f",
        },
        amber: {
          500: "#e8a33d",
          600: "#d6901f",
        },
      },
    },
  },
  plugins: [],
};
