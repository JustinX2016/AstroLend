import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { AstroLendEmblem, LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const PILLARS = [
  { label: "Gno Storage Market", sub: "Liquid stGNOT & dApp Grants" },
  { label: "Expiring State (ttl_v2)", sub: "Dutch-Auction State Sweepers" },
  { label: "Modular Isolated Core", sub: "Self-Repaying Credit & Vault" },
  { label: "AstroUSD + PoR v2", sub: "Signed Oracle & Bridge Shield" },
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
  const ringRotA = (frame * 0.55) % 360;
  const ringRotB = -(frame * 0.38) % 360;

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
          <ParallaxLayer depth={1.1} style={{ marginBottom: 24, position: "relative", display: "grid", placeItems: "center" }}>
            {/* Dual counter-rotating geometric orbital rings */}
            <svg
              width={252}
              height={252}
              viewBox="0 0 252 252"
              style={{ position: "absolute", pointerEvents: "none" }}
            >
              <circle
                cx="126"
                cy="126"
                r="116"
                fill="none"
                stroke={COLORS.brand}
                strokeOpacity="0.22"
                strokeWidth="1.5"
                strokeDasharray="10 8"
                transform={`rotate(${ringRotA.toFixed(1)} 126 126)`}
              />
              <circle
                cx="126"
                cy="126"
                r="102"
                fill="none"
                stroke={COLORS.azure}
                strokeOpacity="0.24"
                strokeWidth="1.5"
                strokeDasharray="4 10"
                transform={`rotate(${ringRotB.toFixed(1)} 126 126)`}
              />
            </svg>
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
            GNOLAND-1 MAINNET DEPLOYED · ONYX-1 LIVE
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
                maxWidth: 1060,
                fontFamily: FONTS.sans,
                fontSize: 30,
                fontWeight: 600,
                lineHeight: 1.35,
                color: COLORS.inkSecondary,
                textAlign: "center",
              }}
            >
              <span style={{ color: COLORS.brand, fontWeight: 700 }}>Gno Storage Market</span>,{" "}
              <span style={{ color: COLORS.azure, fontWeight: 700 }}>Expiring-State Sweepers</span> & Modular Lending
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
              {PILLARS.map((p, idx) => {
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
