import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { ArtworkFrame, LightSheen, RevealLine, SceneEnvelope, TargetBeacon, TokenBadge } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const MARKETS = [
  { pair: "wETH / aUSD", coll: "WETH", lltv: "82%", supply: "11,007 aUSD", tag: "PoR Guarded" },
  { pair: "GNOT / aUSD", coll: "GNOT", lltv: "75%", supply: "2,500 aUSD", tag: "Native GNOT" },
  { pair: "sALP / aUSD", coll: "SALP", lltv: "70%", supply: "3,000 aUSD", tag: "Senior Perp LP" },
  { pair: "ALP / aUSD", coll: "ALP", lltv: "60%", supply: "1,500 aUSD", tag: "Junior Perp LP" },
  { pair: "ALLP / aUSD", coll: "ALLP", lltv: "40%", supply: "1,000 aUSD", tag: "Self-Repaying LP" },
];

export const Scene3HighlightVault: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const camScale = interpolate(frame, [0, 360], [0.99, 1.025], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Animate utilization dot climbing smoothly toward 90% kink target
  const utilProg = interpolate(frame, [40, 220], [0.18, 0.90], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const dotX = 36 + utilProg * 400;
  // Adaptive piecewise kink curve up to 90%
  const dotY =
    utilProg <= 0.9
      ? 148 - (utilProg / 0.9) * 54
      : 94 - ((utilProg - 0.9) / 0.1) * 72;

  const lockP = spring({ frame: Math.max(0, frame - 140), fps, config: SNAPPY_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} rotateY={0.9} driftAmp={2.4}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "0.98fr 1.02fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: Prime Vault Feature Illustration + Timelock Card */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <ArtworkFrame
                src="assets/feature-vault.jpg"
                badge="HIGHLIGHT 01 · PRIME CURATED VAULT (alAUSD)"
                caption="Single-Deposit Real Yield · Zero-Migration Reallocate"
                delay={6}
                width="100%"
                height={495}
              >
                <TargetBeacon xPct={52} yPct={26} num="1" label="5,000 aUSD Seeded · Earning Live" delay={36} align="right" />
                <TargetBeacon xPct={74} yPct={74} num="0s" label="Instant Emergency Deallocate" delay={78} align="left" accent={COLORS.emerald} />
              </ArtworkFrame>

              <div
                style={{
                  padding: "16px 22px",
                  borderRadius: 18,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  opacity: interpolate(lockP, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(lockP, [0, 1], [18, 0]).toFixed(1)}px, 0)`,
                }}
              >
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700, color: COLORS.brand }}>
                    ASYMMETRIC GOVERNANCE TIMELOCK
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 15, fontWeight: 600, color: COLORS.inkPrimary }}>
                    Raise Risk Caps / Fees: <span style={{ color: COLORS.amber }}>24h Wait</span> · Cut Exposure:{" "}
                    <span style={{ color: COLORS.emerald }}>0s Instant</span>
                  </div>
                </div>
                <div
                  style={{
                    padding: "8px 14px",
                    borderRadius: 12,
                    background: COLORS.bgIce,
                    border: `1px solid ${COLORS.borderBrand}`,
                    fontFamily: FONTS.mono,
                    fontSize: 13,
                    fontWeight: 700,
                    color: COLORS.brand,
                  }}
                >
                  0.5% Mgmt · 10% Perf
                </div>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Adaptive IRM Chart + 5 Featured Isolated Markets */}
          <ParallaxLayer depth={1.1}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  ISOLATED MARKETS & ADAPTIVE IRM
                </div>
              </RevealLine>

              <RevealLine delay={16}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONTS.display,
                    fontSize: 44,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    color: COLORS.inkPrimary,
                  }}
                >
                  Target <span style={{ color: COLORS.brand }}>90% Utilization</span> & Auto-Compounding Yield
                </h2>
              </RevealLine>

              {/* Animated SVG Adaptive IRM Curve */}
              <div
                style={{
                  position: "relative",
                  padding: "16px 20px",
                  borderRadius: 20,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontFamily: FONTS.sans, fontSize: 14, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Adaptive Curve IRM · irm_adaptive
                  </span>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 12.5, fontWeight: 700, color: COLORS.brand }}>
                    Utilization: {(utilProg * 100).toFixed(0)}% (Target Kink: 90%)
                  </span>
                </div>
                <svg width="100%" height="155" viewBox="0 0 480 165" style={{ overflow: "visible" }}>
                  <defs>
                    <linearGradient id="irmGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor={COLORS.sky} />
                      <stop offset="85%" stopColor={COLORS.brand} />
                      <stop offset="100%" stopColor={COLORS.brandDeep} />
                    </linearGradient>
                    <linearGradient id="irmFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="rgba(8, 71, 247, 0.22)" />
                      <stop offset="100%" stopColor="rgba(8, 71, 247, 0.0)" />
                    </linearGradient>
                  </defs>
                  {/* Grid & Kink Line */}
                  <line x1="36" y1="148" x2="450" y2="148" stroke={COLORS.borderStrong} strokeWidth="1.2" />
                  <line x1="396" y1="16" x2="396" y2="148" stroke={COLORS.brand} strokeDasharray="5 5" strokeOpacity="0.45" />
                  <path d="M 36 148 L 396 94 L 446 18 L 446 148 Z" fill="url(#irmFill)" />
                  <path d="M 36 148 L 396 94 L 446 18" fill="none" stroke="url(#irmGrad)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                  <text x="396" y="13" textAnchor="middle" fill={COLORS.brand} fontSize="11" fontWeight="700" fontFamily={FONTS.mono}>
                    90% TARGET
                  </text>
                  <circle cx={dotX} cy={dotY} r="13" fill="rgba(8, 71, 247, 0.18)" />
                  <circle cx={dotX} cy={dotY} r="6.5" fill={COLORS.brand} stroke="#ffffff" strokeWidth="2.5" />
                </svg>
              </div>

              {/* Isolated Market Pills */}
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
                        border: `1px solid ${m.coll === "ALLP" ? COLORS.brand : COLORS.borderBrand}`,
                        boxShadow: "0 6px 18px rgba(8, 71, 247, 0.06)",
                        opacity: interpolate(mp, [0, 1], [0, 1]),
                        transform: `translate3d(${interpolate(mp, [0, 1], [24, 0]).toFixed(1)}px, 0, 0)`,
                        overflow: "hidden",
                      }}
                    >
                      <LightSheen startFrame={54 + idx * 12} duration={22} borderRadius={14} />
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <TokenBadge symbol={m.coll} size={30} />
                        <span style={{ fontFamily: FONTS.display, fontSize: 16.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                          {m.pair}
                        </span>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: COLORS.bgIce,
                            fontFamily: FONTS.mono,
                            fontSize: 11.5,
                            fontWeight: 700,
                            color: COLORS.brand,
                          }}
                        >
                          {m.tag}
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: FONTS.mono, fontSize: 13 }}>
                        <span style={{ color: COLORS.inkSecondary, fontWeight: 600 }}>{m.supply}</span>
                        <span style={{ color: COLORS.brand, fontWeight: 800 }}>LTV {m.lltv}</span>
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
