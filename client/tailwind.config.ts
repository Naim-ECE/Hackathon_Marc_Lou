import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0fdf4",
          100: "#dcfce7",
          500: "#22a559",
          600: "#16874a",
          700: "#126c3c",
          900: "#0b3d24",
        },
      },
      fontFamily: {
        sans: ["var(--font-bengali)", "var(--font-latin)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
