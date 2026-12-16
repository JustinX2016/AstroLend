import { Easing, type SpringConfig } from "remotion";

export const COLORS = {
  // Bright White & Electric Royal-Blue Palette
  bgCanvas: "#ffffff",
  bgSoft: "#f8fafc",
  bgTint: "#f1f6ff",
  bgIce: "#eff6ff",
  bgCard: "rgba(255, 255, 255, 0.94)",
  bgCardSoft: "rgba(248, 250, 255, 0.92)",
  bgCode: "#0f172a",

  border: "rgba(15, 23, 42, 0.08)",
  borderStrong: "rgba(15, 23, 42, 0.14)",
  borderBrand: "rgba(8, 71, 247, 0.24)",
  borderBrandStrong: "rgba(8, 71, 247, 0.45)",

  inkPrimary: "#0f172a",
  inkSecondary: "#334155",
  inkMuted: "#64748b",
  inkSubtle: "#94a3b8",

  brand: "#0847f7",
  brandMid: "#2563eb",
  brandLight: "#3b82f6",
  brandTint: "#60a5fa",
  brandDeep: "#1e3a8a",
  brandSoft: "rgba(8, 71, 247, 0.08)",
  brandSoftStrong: "rgba(8, 71, 247, 0.14)",

  azure: "#0284c7",
  sky: "#38bdf8",
  skySoft: "rgba(14, 165, 233, 0.10)",

  emerald: "#059669",
  emeraldLight: "#10b981",
  emeraldSoft: "rgba(5, 150, 105, 0.10)",

  amber: "#d97706",
  amberSoft: "rgba(217, 119, 6, 0.11)",

  rose: "#dc2626",
  roseSoft: "rgba(220, 38, 38, 0.10)",
} as const;

export const FONTS = {
  display: '"Plus Jakarta Sans", "Inter", sans-serif',
  sans: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
} as const;

export const HERO_SPRING: SpringConfig = {
  damping: 20,
  stiffness: 112,
  mass: 0.9,
  overshootClamping: false,
};

export const SNAPPY_SPRING: SpringConfig = {
  damping: 24,
  stiffness: 185,
  mass: 0.7,
  overshootClamping: false,
};

export const SOFT_SPRING: SpringConfig = {
  damping: 28,
  stiffness: 78,
  mass: 1.05,
  overshootClamping: false,
};

export const CINEMA_EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const SMOOTH_IO = Easing.bezier(0.65, 0, 0.35, 1);

export const CARD_SHADOW =
  "0 20px 50px rgba(8, 71, 247, 0.08), 0 4px 16px rgba(15, 23, 42, 0.04)";
export const HERO_SHADOW =
  "0 28px 72px rgba(8, 71, 247, 0.13), 0 8px 24px rgba(15, 23, 42, 0.06)";
