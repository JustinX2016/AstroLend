import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS, SNAPPY_SPRING } from "../design";
import { CAPTIONS, type CaptionCue } from "../timeline.generated";

export const CaptionBar: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  let activeCue: CaptionCue | null = null;
  for (let i = 0; i < CAPTIONS.length; i++) {
    const c = CAPTIONS[i];
    if (frame >= c.startFrame && frame <= c.endFrame) {
      activeCue = c;
      break;
    }
  }

  if (!activeCue) return null;

  const relIn = frame - activeCue.startFrame;
  const relOut = activeCue.endFrame - frame;
  const enterSpring = spring({ frame: relIn, fps, config: SNAPPY_SPRING });
  const opIn = interpolate(enterSpring, [0, 1], [0, 1]);
  const opOut = interpolate(relOut, [0, 5], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ySlide = interpolate(enterSpring, [0, 1], [10, 0]);
  const opacity = Math.min(opIn, opOut);

  if (opacity <= 0.01) return null;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 28,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 40,
        opacity,
        transform: `translate3d(0, ${ySlide.toFixed(2)}px, 0)`,
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          padding: "13px 30px",
          borderRadius: 16,
          background: "rgba(255, 255, 255, 0.94)",
          border: `1.5px solid ${COLORS.borderBrand}`,
          boxShadow: "0 14px 40px rgba(8, 71, 247, 0.14), 0 4px 12px rgba(15, 23, 42, 0.06)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            flexWrap: "wrap",
            justifyContent: "center",
            alignItems: "baseline",
            gap: "0 10px",
            fontFamily: FONTS.sans,
            fontSize: 27,
            fontWeight: 700,
            lineHeight: 1.32,
            letterSpacing: "-0.01em",
          }}
        >
          {activeCue.words.map((w, idx) => {
            const isSpoken = frame >= w.startFrame;
            const isActive = frame >= w.startFrame && frame <= w.endFrame + 2;
            const color = isActive ? COLORS.brand : isSpoken ? COLORS.inkPrimary : COLORS.inkMuted;

            return (
              <span
                key={`${activeCue.startFrame}-${idx}`}
                style={{
                  color,
                  position: "relative",
                  borderBottom: isActive ? `2.5px solid ${COLORS.brand}` : "2.5px solid transparent",
                  paddingBottom: 1,
                }}
              >
                {w.text}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
