import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0fdf4",
          100: "#dcfce7",
          200: "#bbf7d0",
          500: "#22a559",
          600: "#16874a",
          700: "#126c3c",
          900: "#0b3d24",
        },
      },
      fontFamily: {
        sans: ["var(--font-bengali)", "var(--font-latin)", "system-ui", "sans-serif"],
      },
      keyframes: {
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        fadeUp: { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "none" } },
        slideDown: { from: { opacity: "0", transform: "translateY(-8px)" }, to: { opacity: "1", transform: "none" } },
        glow: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(34,165,89,0)" },
          "50%": { boxShadow: "0 0 24px 3px rgba(34,165,89,0.38)" },
        },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
        drift: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } },
      },
      animation: {
        "fade-in": "fadeIn 0.5s ease-out both",
        "fade-up": "fadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) both",
        "slide-down": "slideDown 0.25s ease-out both",
        glow: "glow 3s ease-in-out infinite",
        shimmer: "shimmer 1.8s linear infinite",
        drift: "drift 5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
