import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { AstroLendEmblem, LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SHADOW, HERO_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const MILESTONES = [
  {
    phase: "PHASE 01 · DONE",
    title: "Onyx-1 Live & Security Audit",
    desc: "Storage Market, Isolated Core, Prime Vault & Multi-Wave Hardening.",
    status: "DEPLOYED",
    active: true,
  },
  {
    phase: "PHASE 02 · ACTIVE",
    title: "gnoland-1 Mainnet Beta",
    desc: "19 production contracts deployed · 10/19 already LIVE via GPAS.",
    status: "10/19 LIVE",
    active: true,
  },
  {
    phase: "PHASE 03 · NEXT",
    title: "Mainnet Bootstrap & Grants",
    desc: "Activate stGNOT & aUSDb markets + builder TTL storage grants.",
    status: "BOOTSTRAPPING",
    active: false,
  },
  {
    phase: "PHASE 04 · SCALE",
    title: "B2B Vaults & Governance",
    desc: "Permissionless curated vaults & multisig timelock handover.",
    status: "SCALING",
    active: false,
  },
];

export const Scene8RoadmapOutro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.03], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const railProg = interpolate(frame, [20, 120], [0, 1], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const ctaP = spring({ frame: Math.max(0, frame - 95), fps, config: HERO_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES} isLast>
      <CameraRig scale={camScale} driftAmp={2.2}>
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "86px 72px 112px",
            gap: 28,
          }}
        >
          <RevealLine delay={6}>
            <div style={{ fontFamily: FONTS.mono, fontSize: 13.5, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.09em", textAlign: "center" }}>
              ROADMAP · GNOLAND-1 MAINNET & ECOSYSTEM SCALE
            </div>
          </RevealLine>

          <RevealLine delay={14}>
            <h2
              style={{
                margin: 0,
                fontFamily: FONTS.display,
                fontSize: 52,
                fontWeight: 800,
                lineHeight: 1.08,
                color: COLORS.inkPrimary,
                textAlign: "center",
              }}
            >
              Built for Gno.land.{" "}
              <span style={{ color: COLORS.brand }}>Deployed on Mainnet Today.</span>
            </h2>
          </RevealLine>

          {/* 4-Node Sapphire Roadmap Rail */}
          <ParallaxLayer depth={0.85} style={{ width: "100%", maxWidth: 1680 }}>
            <div style={{ position: "relative", paddingTop: 22 }}>
              <div
                style={{
                  position: "absolute",
                  top: 34,
                  left: "8%",
                  right: "8%",
                  height: 4,
                  borderRadius: 999,
                  background: "rgba(8, 71, 247, 0.12)",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${(railProg * 100).toFixed(1)}%`,
                    borderRadius: 999,
                    background: `linear-gradient(90deg, ${COLORS.emeraldLight}, ${COLORS.brand}, ${COLORS.sky})`,
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20, alignItems: "stretch" }}>
                {MILESTONES.map((m, idx) => {
                  const mp = spring({ frame: Math.max(0, frame - (24 + idx * 14)), fps, config: HERO_SPRING });
                  return (
                    <div
                      key={m.phase}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        height: "100%",
                        opacity: interpolate(mp, [0, 0.35, 1], [0, 1, 1]),
                        transform: `translate3d(0, ${interpolate(mp, [0, 1], [26, 0]).toFixed(1)}px, 0)`,
                      }}
                    >
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: "50%",
                          background: m.active ? COLORS.emeraldLight : COLORS.brand,
                          border: "4px solid #ffffff",
                          boxShadow: `0 0 0 2px ${m.active ? COLORS.emeraldLight : COLORS.brand}, 0 6px 16px rgba(8,71,247,0.25)`,
                          marginBottom: 16,
                          zIndex: 2,
                        }}
                      />
                      <div
                        style={{
                          position: "relative",
                          width: "100%",
                          flex: 1,
                          padding: "18px 20px",
                          borderRadius: 20,
                          background: COLORS.bgCard,
                          border: `1.5px solid ${m.active ? COLORS.brand : COLORS.borderBrand}`,
                          boxShadow: CARD_SHADOW,
                          overflow: "hidden",
                        }}
                      >
                        <LightSheen startFrame={40 + idx * 14} duration={24} borderRadius={20} />
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 800, color: COLORS.brand }}>
                            {m.phase}
                          </span>
                          <span
                            style={{
                              padding: "3px 9px",
                              borderRadius: 999,
                              background: m.active ? COLORS.emeraldSoft : COLORS.bgIce,
                              fontFamily: FONTS.mono,
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: m.active ? COLORS.emerald : COLORS.brand,
                            }}
                          >
                            {m.status}
                          </span>
                        </div>
                        <div style={{ marginTop: 8, fontFamily: FONTS.display, fontSize: 18.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                          {m.title}
                        </div>
                        <div style={{ marginTop: 6, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted, lineHeight: 1.4 }}>
                          {m.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </ParallaxLayer>

          {/* Centered Brand Launch CTA Bar */}
          <ParallaxLayer depth={1.1}>
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                gap: 28,
                padding: "20px 34px",
                borderRadius: 26,
                background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
                border: `2px solid ${COLORS.brand}`,
                boxShadow: HERO_SHADOW,
                opacity: interpolate(ctaP, [0, 0.35, 1], [0, 1, 1]),
                transform: `translate3d(0, ${interpolate(ctaP, [0, 1], [24, 0]).toFixed(1)}px, 0)`,
                overflow: "hidden",
              }}
            >
              <LightSheen startFrame={112} duration={34} borderRadius={26} />
              <AstroLendEmblem size={88} reverseAssembled={false} />
              <div>
                <div style={{ fontFamily: FONTS.display, fontSize: 27, fontWeight: 800, color: COLORS.inkPrimary }}>
                  Explore <span style={{ color: COLORS.brand }}>AstroLend & Gno Storage Market</span>
                </div>
                <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 16, fontWeight: 600, color: COLORS.inkSecondary }}>
                  19 Mainnet Contracts · Interactive Onyx-1 Demo · 24/7 Solvency Proofs
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginLeft: 18 }}>
                <div
                  style={{
                    padding: "10px 22px",
                    borderRadius: 14,
                    background: COLORS.brand,
                    color: "#ffffff",
                    fontFamily: FONTS.mono,
                    fontSize: 16,
                    fontWeight: 800,
                    textAlign: "center",
                    boxShadow: "0 10px 26px rgba(8, 71, 247, 0.35)",
                  }}
                >
                  https://lend.astroteam.site
                </div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 12.5, fontWeight: 700, color: COLORS.inkMuted, textAlign: "center" }}>
                  github.com/JustinX2016/AstroLend
                </div>
              </div>
            </div>
          </ParallaxLayer>
        </AbsoluteFill>
      </CameraRig>
    </SceneEnvelope>
  );
};
