import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { AstroLendEmblem, LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const PARTNERS = [
  { label: "AstroOracle v2 + PoR", sub: "Ed25519 Signed Feeds" },
  { label: "AstroUSD (aUSD)", sub: "Decentralized Stablecoin" },
  { label: "AstroPerpetual", sub: "sALP & ALP Collateral" },
  { label: "AstroLock × AstroSwap", sub: "Self-Repaying LP Credit" },
];

export const Scene1Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const camScale = interpolate(frame, [0, 120, 260], [0.97, 1.0, 1.035], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const badgeP = spring({ frame: Math.max(0, frame - 36), fps, config: SNAPPY_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES} isFirst>
      <CameraRig scale={camScale} driftAmp={2.8}>
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "70px 100px 115px",
          }}
        >
          <ParallaxLayer depth={1.1} style={{ marginBottom: 24 }}>
            <AstroLendEmblem size={172} reverseAssembled lockFrame={26} />
          </ParallaxLayer>

          {/* Editorial Pill */}
          <div
            style={{
              opacity: interpolate(badgeP, [0, 1], [0, 1]),
              transform: `translate3d(0, ${interpolate(badgeP, [0, 1], [14, 0]).toFixed(1)}px, 0)`,
              padding: "8px 20px",
              borderRadius: 999,
              background: COLORS.bgIce,
              border: `1px solid ${COLORS.borderBrand}`,
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 20,
              fontFamily: FONTS.mono,
              fontSize: 13.5,
              fontWeight: 700,
              color: COLORS.brand,
              letterSpacing: "0.06em",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: COLORS.emeraldLight,
                boxShadow: `0 0 10px ${COLORS.emeraldLight}`,
              }}
            />
            LIVE ON GNO.LAND ONYX TESTNET · ASTROLEND V2
          </div>

          <RevealLine delay={20} distance={54}>
            <h1
              style={{
                margin: 0,
                fontFamily: FONTS.display,
                fontSize: 88,
                fontWeight: 800,
                letterSpacing: "-0.035em",
                lineHeight: 1.02,
                color: COLORS.inkPrimary,
                textAlign: "center",
              }}
            >
              Astro<span style={{ color: COLORS.brand }}>Lend</span>
            </h1>
          </RevealLine>

          <RevealLine delay={32} distance={36} style={{ marginTop: 18 }}>
            <p
              style={{
                margin: 0,
                maxWidth: 1040,
                fontFamily: FONTS.sans,
                fontSize: 30,
                fontWeight: 600,
                lineHeight: 1.35,
                color: COLORS.inkSecondary,
                textAlign: "center",
              }}
            >
              3-Layer Modular Money Market,{" "}
              <span style={{ color: COLORS.brand, fontWeight: 700 }}>Curated Yield Vaults</span> &{" "}
              <span style={{ color: COLORS.azure, fontWeight: 700 }}>Self-Repaying LP Credit</span>
            </p>
          </RevealLine>

          {/* Connected Ecosystem Chips */}
          <ParallaxLayer depth={0.7}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(230px, 1fr))",
                gap: 18,
                marginTop: 38,
                width: 1120,
              }}
            >
              {PARTNERS.map((p, idx) => {
                const sp = spring({
                  frame: Math.max(0, frame - (48 + idx * 8)),
                  fps,
                  config: HERO_SPRING,
                });
                return (
                  <div
                    key={p.label}
                    style={{
                      position: "relative",
                      padding: "16px 20px",
                      borderRadius: 18,
                      background: COLORS.bgCard,
                      border: `1.5px solid ${COLORS.borderBrand}`,
                      boxShadow: CARD_SHADOW,
                      opacity: interpolate(sp, [0, 0.35, 1], [0, 1, 1]),
                      transform: `translate3d(0, ${interpolate(sp, [0, 1], [26, 0]).toFixed(1)}px, 0)`,
                      overflow: "hidden",
                    }}
                  >
                    <LightSheen startFrame={56 + idx * 10} duration={26} borderRadius={18} />
                    <div
                      style={{
                        fontFamily: FONTS.display,
                        fontSize: 17,
                        fontWeight: 700,
                        color: COLORS.brand,
                      }}
                    >
                      {p.label}
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontFamily: FONTS.sans,
                        fontSize: 13.5,
                        fontWeight: 500,
                        color: COLORS.inkMuted,
                      }}
                    >
                      {p.sub}
                    </div>
                  </div>
                );
              })}
            </div>
          </ParallaxLayer>
        </AbsoluteFill>
      </CameraRig>
    </SceneEnvelope>
  );
};
