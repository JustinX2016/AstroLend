import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { LightSheen, RevealLine, SceneEnvelope, TokenBadge } from "../components/MotionEffects";
import { LendingVaultStage } from "../components/MotionVisuals";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const MARKETS = [
  { pair: "stGNOT / aUSD", coll: "STGNOT", lltv: "78%", desc: "Self-Repaying Storage LP", tag: "Storage Collateral" },
  { pair: "GNOT / aUSD", coll: "GNOT", lltv: "75%", desc: "Native Gno.land Collateral", tag: "Native GNOT" },
  { pair: "aLLP / aUSD", coll: "ALLP", lltv: "40%", desc: "AstroPerp LP Adapter", tag: "Perp Yield LP" },
  { pair: "Prime Vault (alAUSD)", coll: "AUSD", lltv: "Curated", desc: "Auto-Allocated Passive Yield", tag: "1-Click Vault" },
];

export const Scene5HighlightStgnotLending: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.026], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const utilProg = interpolate(frame, [40, 220], [0.22, 0.90], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const dotX = 36 + utilProg * 400;
  const dotY =
    utilProg <= 0.9
      ? 148 - (utilProg / 0.9) * 54
      : 94 - ((utilProg - 0.9) / 0.1) * 72;

  const lockP = spring({ frame: Math.max(0, frame - 90), fps, config: SNAPPY_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} rotateY={0.85} driftAmp={2.4}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "0.98fr 1.02fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: 3-Layer Stack + Self-Repaying stGNOT Meter + Timelock Card */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <LendingVaultStage height={505} />

              <div
                style={{
                  padding: "15px 22px",
                  borderRadius: 18,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  opacity: interpolate(lockP, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(lockP, [0, 1], [16, 0]).toFixed(1)}px, 0)`,
                }}
              >
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                    ASYMMETRIC GOVERNANCE TIMELOCK
                  </div>
                  <div style={{ marginTop: 3, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                    Raise Caps: <span style={{ color: COLORS.amber }}>24h Wait</span> · Cut Risk:{" "}
                    <span style={{ color: COLORS.emerald }}>0s Instant</span>
                  </div>
                </div>
                <span
                  style={{
                    padding: "7px 13px",
                    borderRadius: 12,
                    background: COLORS.bgIce,
                    border: `1px solid ${COLORS.borderBrand}`,
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    fontWeight: 700,
                    color: COLORS.brand,
                    whiteSpace: "nowrap",
                  }}
                >
                  ZERO CONTAGION
                </span>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Editorial Headline + Adaptive IRM Chart + 4 Featured Markets */}
          <ParallaxLayer depth={1.12}>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  ISOLATED LENDING & PRIME CURATED VAULT
                </div>
              </RevealLine>

              <RevealLine delay={16}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONTS.display,
                    fontSize: 43,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    color: COLORS.inkPrimary,
                  }}
                >
                  Self-Repaying <span style={{ color: COLORS.brand }}>stGNOT Credit</span> & Curated Prime Vault
                </h2>
              </RevealLine>

              {/* Animated SVG Adaptive IRM Curve */}
              <div
                style={{
                  position: "relative",
                  padding: "14px 20px",
                  borderRadius: 20,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                  <span style={{ fontFamily: FONTS.sans, fontSize: 14, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Adaptive Curve IRM · irm_adaptive
                  </span>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700, color: COLORS.brand }}>
                    Utilization: {(utilProg * 100).toFixed(0)}% (Target Kink: 90%)
                  </span>
                </div>
                <svg width="100%" height="145" viewBox="0 0 480 165" style={{ overflow: "visible" }}>
                  <defs>
                    <linearGradient id="irmGrad5" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={COLORS.sky} />
                      <stop offset="85%" stopColor={COLORS.brand} />
                      <stop offset="100%" stopColor={COLORS.brandDeep} />
                    </linearGradient>
                    <linearGradient id="irmFill5" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(8, 71, 247, 0.22)" />
                      <stop offset="100%" stopColor="rgba(8, 71, 247, 0.0)" />
                    </linearGradient>
                  </defs>
                  <line x1="36" y1="148" x2="450" y2="148" stroke={COLORS.borderStrong} strokeWidth="1.2" />
                  <line x1="396" y1="16" x2="396" y2="148" stroke={COLORS.brand} strokeDasharray="5 5" strokeOpacity="0.45" />
                  <path d="M 36 148 L 396 94 L 446 18 L 446 148 Z" fill="url(#irmFill5)" />
                  <path d="M 36 148 L 396 94 L 446 18" fill="none" stroke="url(#irmGrad5)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  <text x="396" y="13" textAnchor="middle" fill={COLORS.brand} fontSize="11" fontWeight="700" fontFamily={FONTS.mono}>
                    90% TARGET
                  </text>
                  <circle cx={dotX} cy={dotY} r="13" fill="rgba(8, 71, 247, 0.18)" />
                  <circle cx={dotX} cy={dotY} r="6.5" fill={COLORS.brand} stroke="#ffffff" strokeWidth="2.5" />
                </svg>
              </div>

              {/* Isolated Markets & Vault List */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {MARKETS.map((m, idx) => {
                  const mp = spring({ frame: Math.max(0, frame - (48 + idx * 12)), fps, config: SNAPPY_SPRING });
                  return (
                    <div
                      key={m.pair}
                      style={{
                        position: "relative",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "11px 18px",
                        borderRadius: 14,
                        background: COLORS.bgCard,
                        border: `1.2px solid ${m.coll === "STGNOT" ? COLORS.brand : COLORS.borderBrand}`,
                        boxShadow: "0 6px 18px rgba(8, 71, 247, 0.06)",
                        opacity: interpolate(mp, [0, 1], [0, 1]),
                        transform: `translate3d(${interpolate(mp, [0, 1], [24, 0]).toFixed(1)}px, 0, 0)`,
                        overflow: "hidden",
                      }}
                    >
                      <LightSheen startFrame={54 + idx * 12} duration={22} borderRadius={14} />
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <TokenBadge symbol={m.coll} size={30} />
                        <div>
                          <div style={{ fontFamily: FONTS.display, fontSize: 16, fontWeight: 700, color: COLORS.inkPrimary }}>
                            {m.pair}
                          </div>
                          <div style={{ fontFamily: FONTS.sans, fontSize: 12, color: COLORS.inkMuted }}>{m.desc}</div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: m.coll === "STGNOT" ? COLORS.emeraldSoft : COLORS.bgIce,
                            fontFamily: FONTS.mono,
                            fontSize: 11,
                            fontWeight: 700,
                            color: m.coll === "STGNOT" ? COLORS.emerald : COLORS.brand,
                          }}
                        >
                          {m.tag}
                        </span>
                        <span style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 800, color: COLORS.brand }}>
                          {m.lltv === "Curated" ? "VAULT" : `LTV ${m.lltv}`}
                        </span>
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
