import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { ArtworkFrame, CountUp, LightSheen, RevealLine, SceneEnvelope, TargetBeacon } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const KPI_CARDS = [
  {
    value: 13,
    suffix: "",
    label: "Active GnoVM Realms & Packages",
    detail: "Modular DAG deployed & live on onyx-1",
    accent: COLORS.brand,
    delay: 42,
  },
  {
    value: 6,
    suffix: "",
    label: "Isolated Live Markets",
    detail: "wETH · GNOT · aUSD · sALP · ALP · ALLP",
    accent: COLORS.brandMid,
    delay: 58,
  },
  {
    value: 19,
    prefix: "$",
    suffix: "K+",
    label: "Onyx Testnet Liquidity",
    detail: "alAUSD Vault + Direct Market Supply",
    accent: COLORS.azure,
    delay: 74,
  },
  {
    value: 4,
    suffix: "/4",
    label: "Continuous Solvency Invariants",
    detail: "core_v1 · vault_v1 · swap_desk_v1 · adp_astrolock_v1",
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
          {/* Left: High-Res 3-Layer Visual + Problem Card */}
          <ParallaxLayer depth={0.9}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <ArtworkFrame
                src="assets/hero-3layer.jpg"
                badge="3-LAYER MODULAR ARCHITECTURE"
                caption="Zero Core Migrations · Isolated Risk Silos"
                delay={6}
                width="100%"
                height={510}
              >
                <TargetBeacon xPct={50} yPct={24} num={1} label="Immutable Isolated Core" delay={30} align="right" />
                <TargetBeacon xPct={73} yPct={54} num={2} label="Pluggable Risk Adapters" delay={52} align="left" />
                <TargetBeacon xPct={32} yPct={78} num={3} label="Curated alAUSD Vault" delay={72} align="right" />
              </ArtworkFrame>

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
                    ✕ LEGACY SHARED POOLS
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkSecondary }}>
                    One crash or bridge exploit drains every lender
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                    ✓ ASTROLEND ISOLATION
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                    Zero contagion across Gno.land asset pairs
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
                  PROBLEM SOLVED & ECOSYSTEM SCALE
                </div>
              </RevealLine>

              <RevealLine delay={16}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONTS.display,
                    fontSize: 48,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    letterSpacing: "-0.025em",
                    color: COLORS.inkPrimary,
                  }}
                >
                  Contagion-Free Credit for{" "}
                  <span style={{ color: COLORS.brand }}>Gno.land DeFi</span>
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
                  Each pair lives in its own isolated silo with live Proof-of-Reserve guards, unlocking bridged assets, perpetual LP, and locked DEX liquidity safely.
                </p>
              </RevealLine>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginTop: 6 }}>
                {KPI_CARDS.map((k, idx) => {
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
                        <CountUp
                          to={k.value}
                          startFrame={k.delay}
                          duration={26}
                          prefix={k.prefix ?? ""}
                          suffix={k.suffix}
                        />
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
