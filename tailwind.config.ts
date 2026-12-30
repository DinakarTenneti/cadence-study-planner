import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#F7F5F0",
        surface: "#FFFFFF",
        "surface-subtle": "#F0EDE6",
        ink: "#18181B",
        "ink-muted": "#64605A",
        "ink-subtle": "#969188",
        border: "#E6E2D8",
        accent: {
          DEFAULT: "#0F5C56",
          hover: "#0C4A45",
          soft: "#E6F2F0",
          ring: "#1E847C",
        },
        warn: {
          DEFAULT: "#B45309",
          soft: "#FEF3C7",
        },
        danger: {
          DEFAULT: "#BE123C",
          soft: "#FFE4E6",
        },
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "ui-sans-serif", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(24, 24, 27, 0.04), 0 4px 12px rgba(24, 24, 27, 0.02)",
        elevated: "0 8px 30px rgba(24, 24, 27, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
