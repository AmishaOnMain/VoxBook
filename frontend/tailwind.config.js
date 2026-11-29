/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        "bg-primary": "#191A1A",
        "bg-secondary": "#222424",
        surface: "#292B2B",
        "surface-elevated": "#303333",
        "text-primary": "#F1EEE8",
        "text-secondary": "#A7A6A0",
        border: "#393B3A",
        accent: "#C69A55",
        "accent-hover": "#D5AC70",
        success: "#5F8D6B",
        error: "#B85450",
      },
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        serif: ["'DM Serif Display'", "Georgia", "Times New Roman", "serif"],
      },
    },
  },
  plugins: [],
};
