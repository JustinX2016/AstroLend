import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { COLORS, FONTS } from "../design";
import { CAPTIONS, SCENES, TOTAL_FRAMES } from "../timeline.generated";

export const ChromeHUD: React.FC = () => {
  const frame = useCurrentFrame();

  let activeScene = SCENES[0];
  for (const s of SCENES) {
    if (frame >= s.startFrame && frame < s.endFrame) {
      activeScene = s;
      break;
    }
  }
  if (frame >= TOTAL_FRAMES) activeScene = SCENES[SCENES.length - 1];

  const introFade = interpolate(frame, [26, 44], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const lastCue = CAPTIONS[CAPTIONS.length - 1];
  const lastScene = SCENES[SCENES.length - 1];
  const outroFadeStart = lastCue ? lastCue.startFrame - 8 : lastScene.voEndFrame - 64;
  const outroFade = interpolate(frame, [outroFadeStart - 14, outroFadeStart], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const opacity = Math.min(introFade, outroFade);
  if (opacity <= 0.01) return null;

  const progressPct = Math.max(0, Math.min(100, (frame / Math.max(1, TOTAL_FRAMES - 1)) * 100));

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity,
        zIndex: 30,
      }}
    >
      {/* Top Progress Track */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 4,
          background: "rgba(8, 71, 247, 0.08)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progressPct.toFixed(3)}%`,
            background: `linear-gradient(90deg, ${COLORS.brand} 0%, ${COLORS.brandLight} 58%, ${COLORS.sky} 100%)`,
            boxShadow: "0 0 12px rgba(8, 71, 247, 0.45)",
          }}
        />
      </div>

      {/* Left Chapter Pill */}
      <div
        style={{
          position: "absolute",
          top: 24,
          left: 44,
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "8px 16px",
          borderRadius: 999,
          background: "rgba(255, 255, 255, 0.92)",
          border: `1px solid ${COLORS.borderBrand}`,
          boxShadow: "0 10px 28px rgba(8, 71, 247, 0.09)",
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: COLORS.brand,
            boxShadow: `0 0 10px ${COLORS.brandLight}`,
          }}
        />
        <span
          style={{
            fontFamily: FONTS.mono,
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.08em",
            color: COLORS.brand,
          }}
        >
          {activeScene.actLabel}
        </span>
        <span style={{ color: COLORS.borderStrong, fontSize: 12 }}>|</span>
        <span
          style={{
            fontFamily: FONTS.sans,
            fontSize: 13,
            fontWeight: 600,
            color: COLORS.inkPrimary,
          }}
        >
          {activeScene.title}
        </span>
      </div>

      {/* Right Live Onyx Pill */}
      <div
        style={{
          position: "absolute",
          top: 24,
          right: 44,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 16px",
          borderRadius: 999,
          background: "rgba(255, 255, 255, 0.92)",
          border: `1px solid ${COLORS.borderBrand}`,
          boxShadow: "0 10px 28px rgba(8, 71, 247, 0.09)",
          fontFamily: FONTS.mono,
          fontSize: 12,
          fontWeight: 700,
          color: COLORS.inkSecondary,
        }}
      >
        <span style={{ color: COLORS.emerald }}>●</span>
        <span>GNOLAND-1 BETA · ONYX-1 LIVE · LEND.ASTROTEAM.SITE</span>
      </div>
    </div>
  );
};
