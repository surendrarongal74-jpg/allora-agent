/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["var(--font)", "Inter", "system-ui", "sans-serif"] },
      colors: { accent: "var(--accent)" },
      keyframes: { rise: { from: { opacity: 0, transform: "translateY(24px)" }, to: { opacity: 1, transform: "none" } } },
      animation: { rise: "rise .8s cubic-bezier(.2,.7,.2,1) both" },
    },
  },
  plugins: [],
};
