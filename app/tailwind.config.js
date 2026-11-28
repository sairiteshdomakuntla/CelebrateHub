/** @type {import('tailwindcss').Config} */
// Mirrors src/theme/colors.ts — keep the two in sync.
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        canvas: "#F6F5F2",
        surface: { DEFAULT: "#FFFFFF", muted: "#F1EFEB" },
        line: { DEFAULT: "#E6E3DD", strong: "#D6D2CA" },
        ink: { DEFAULT: "#18171C", 2: "#5F5C66", 3: "#8E8B95" },
        brand: { DEFAULT: "#D23A5F", pressed: "#B42E4F", soft: "#FBE9EE", line: "#F4CCD7" },
        marigold: { DEFAULT: "#E9A23B", text: "#A86E00" },
        success: { DEFAULT: "#1E7F55", bg: "#E6F4EC", line: "#C5E6D3" },
        warning: { DEFAULT: "#8F5D00", bg: "#FDF3DE", line: "#F2DDA8" },
        danger: { DEFAULT: "#C0354F", bg: "#FCEBEE", line: "#F5C6D0" },
        info: { DEFAULT: "#2D5BBF", bg: "#EAF0FC", line: "#C9D7F4" },
      },
      borderRadius: {
        xl: "12px",
        "2xl": "16px",
        "3xl": "20px",
      },
    },
  },
  plugins: [],
};
