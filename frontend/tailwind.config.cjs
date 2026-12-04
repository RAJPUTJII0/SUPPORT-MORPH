/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        ink: "#172438",
        muted: "#6d7b90",
        brand: "#3568e8",
        canvas: "#f5f7fb",
      },
      boxShadow: {
        card: "0 22px 65px rgba(31, 51, 84, 0.10)",
      },
    },
  },
  plugins: [],
};
