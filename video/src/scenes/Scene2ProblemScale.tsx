import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { CountUp, LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { StorageFlywheelStage } from "../components/MotionVisuals";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const KPI_CARDS = [
  {
    value: 19,
    suffix: "",
    label: "Mainnet Production Contracts",
    detail: "6 pure packages + 13 realms on gnoland-1",
    accent: COLORS.brand,
    delay: 42,
  },
  {
    value: 10,
    suffix: "/19",
    label: "GPAS Live & Advancing",
    detail: "Core, Registry, Storage & Dutch Bounty LIVE",
    accent: COLORS.brandMid,
    delay: 58,
  },
  {
    value: 4,
    suffix: "",
    label: "Storage Market Pillars",
    detail: "stGNOT · Grants · TTL Sweeper · Lending",
    accent: COLORS.azure,
    delay: 74,
  },
  {
    value: 24,
    suffix: "/7",
    label: "Keeper & Solvency Proof",
    detail: "Automated sweeps & live invariant API",
    accent: COLORS.emerald,
    delay: 90,
  },
];

export const Scene2ProblemScale: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const camScale = interpolate(frame, [0, 320], [0.99, 1.022], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const camX = interpolate(frame, [0, 320], [10, -8], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const contrastP = spring({ frame: Math.max(0, frame - 22), fps, config: HERO_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} x={camX} rotateY={-1.0} driftAmp={2.5}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "1.02fr 1fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: Full Motion Procedural Flywheel + Contrast Strip */}
          <ParallaxLayer depth={0.9}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <StorageFlywheelStage height={510} />

              <div
                style={{
                  padding: "16px 22px",
                  borderRadius: 18,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 18,
                  opacity: interpolate(contrastP, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(contrastP, [0, 1], [20, 0]).toFixed(1)}px, 0)`,
                }}
              >
                <div style={{ borderRight: `1px solid ${COLORS.border}`, paddingRight: 16 }}>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.rose }}>
                    ✕ TRAPPED STORAGE DEPOSITS
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkSecondary }}>
                    dApps lock treasury capital forever in bloated state
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                    ✓ LIQUID STORAGE MARKET
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                    Pooled deposits, clean sweeps & real stGNOT yield
                  </div>
                </div>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Editorial Problem Copy & 2x2 Animated KPI Grid */}
          <ParallaxLayer depth={1.15}>
            <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
              <RevealLine delay={8}>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 13.5,
                    fontWeight: 700,
                    color: COLORS.brand,
                    letterSpacing: "0.08em",
                  }}
                >
                  THE GNO STORAGE BOTTLENECK
                </div>
              </RevealLine>

              <RevealLine delay={16}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONTS.display,
                    fontSize: 47,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    letterSpacing: "-0.025em",
                    color: COLORS.inkPrimary,
                  }}
                >
                  Turning Gno Storage Deposits into{" "}
                  <span style={{ color: COLORS.brand }}>Liquid Yield</span>
                </h2>
              </RevealLine>

              <RevealLine delay={26}>
                <p
                  style={{
                    margin: 0,
                    fontFamily: FONTS.sans,
                    fontSize: 20,
                    lineHeight: 1.5,
                    color: COLORS.inkSecondary,
                  }}
                >
                  Every byte on Gno.land locks GNOT. AstroLend unlocks that capital with liquid stGNOT paymasters, open TTL state sweepers, and isolated lending liquidity.
                </p>
              </RevealLine>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginTop: 6 }}>
                {KPI_CARDS.map((k) => {
                  const sp = spring({
                    frame: Math.max(0, frame - k.delay),
                    fps,
                    config: HERO_SPRING,
                  });
                  return (
                    <div
                      key={k.label}
                      style={{
                        position: "relative",
                        padding: "22px 24px",
                        borderRadius: 22,
                        background: COLORS.bgCard,
                        border: `1.5px solid ${COLORS.borderBrand}`,
                        boxShadow: CARD_SHADOW,
                        opacity: interpolate(sp, [0, 0.35, 1], [0, 1, 1]),
                        transform: `translate3d(0, ${interpolate(sp, [0, 1], [28, 0]).toFixed(1)}px, 0) scale(${interpolate(sp, [0, 1], [0.95, 1]).toFixed(4)})`,
                        overflow: "hidden",
                      }}
                    >
                      <LightSheen startFrame={k.delay + 12} duration={26} borderRadius={22} />
                      <div
                        style={{
                          fontFamily: FONTS.display,
                          fontSize: 46,
                          fontWeight: 800,
                          lineHeight: 1,
                          color: k.accent,
                          letterSpacing: "-0.03em",
                        }}
                      >
                        <CountUp to={k.value} startFrame={k.delay} duration={26} suffix={k.suffix} />
                      </div>
                      <div
                        style={{
                          marginTop: 10,
                          fontFamily: FONTS.display,
                          fontSize: 16.5,
                          fontWeight: 700,
                          color: COLORS.inkPrimary,
                        }}
                      >
                        {k.label}
                      </div>
                      <div
                        style={{
                          marginTop: 4,
                          fontFamily: FONTS.sans,
                          fontSize: 13.5,
                          color: COLORS.inkMuted,
                        }}
                      >
                        {k.detail}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ParallaxLayer>
        </AbsoluteFill>
      </CameraRig>
    </SceneEnvelope>
  );
};
