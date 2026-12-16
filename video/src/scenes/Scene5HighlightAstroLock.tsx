import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { ArtworkFrame, LightSheen, RevealLine, SceneEnvelope, TargetBeacon } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const LOOP_STEPS = [
  { step: "01", title: "Lock & Reserve", desc: "AstroLock Lock #7 pledged via ReservePledge → PledgeLock", badge: "0 Core Redeploy" },
  { step: "02", title: "Fair-LP NAV Pricing", desc: "128-bit geometric-mean oracle + 15% safety haircut", badge: "Flash-Swap Safe" },
  { step: "03", title: "0.3% Fee Harvest", desc: "AstroSwap trading fees auto-sweep via swap_desk_v1", badge: "Autonomous Sweep" },
  { step: "04", title: "Debt Paydown", desc: "HarvestAndRepay reduces core_v1 borrow_shares directly", badge: "Zero Unlock" },
];

export const Scene5HighlightAstroLock: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.028], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Live debt drops smoothly from 10.0000 -> 9.9223 aUSD after swap fee sweep
  const debtVal = interpolate(frame, [65, 220], [10.0, 9.922344], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const repaidVal = 10.0 - debtVal;
  const barPct = interpolate(frame, [65, 220], [21.3, 18.2], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const metricP = spring({ frame: Math.max(0, frame - 42), fps, config: HERO_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} rotateY={-0.8} driftAmp={2.4}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "0.98fr 1.02fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: Custom Generated White & Blue AstroLock Self-Repay Illustration */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <ArtworkFrame
                src="assets/feature-astrolock.jpg"
                badge="HIGHLIGHT 03 · ASTROLOCK SELF-REPAYING LP"
                caption="adp_astrolock_v1 · Non-Destructive LP Collateral"
                delay={6}
                width="100%"
                height={500}
              >
                <TargetBeacon xPct={30} yPct={28} num="NFT" label="Locked AstroSwap LP #3 (Lock #7)" delay={32} align="right" />
                <TargetBeacon xPct={74} yPct={66} num="$" label="0.3% Swap Fees → Auto-Repay" delay={68} align="left" accent={COLORS.emerald} />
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
                  opacity: interpolate(metricP, [0, 1], [0, 1]),
                }}
              >
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                    NON-DESTRUCTIVE LIQUIDATION GUARANTEE
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                    Liquidations transfer Lock NFT ownership — underlying DEX liquidity stays locked.
                  </div>
                </div>
                <span
                  style={{
                    padding: "6px 12px",
                    borderRadius: 10,
                    background: COLORS.emeraldSoft,
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    fontWeight: 700,
                    color: COLORS.emerald,
                    whiteSpace: "nowrap",
                  }}
                >
                  ZERO RUG-PULL
                </span>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Live Debt Paydown Meter + 4-Step Self-Repaying Loop */}
          <ParallaxLayer depth={1.15}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  SELF-REPAYING CREDIT ENGINE · ONYX-1 LIVE DEMO
                </div>
              </RevealLine>

              <RevealLine delay={16}>
                <h2
                  style={{
                    margin: 0,
                    fontFamily: FONTS.display,
                    fontSize: 45,
                    fontWeight: 800,
                    lineHeight: 1.08,
                    color: COLORS.inkPrimary,
                  }}
                >
                  Locked DEX Liquidity That{" "}
                  <span style={{ color: COLORS.brand }}>Pays Down Its Own Loan</span>
                </h2>
              </RevealLine>

              {/* Live Animated On-Chain Debt Reduction Card */}
              <div
                style={{
                  position: "relative",
                  padding: "18px 22px",
                  borderRadius: 20,
                  background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
                  border: `1.5px solid ${COLORS.brand}`,
                  boxShadow: CARD_SHADOW,
                  overflow: "hidden",
                }}
              >
                <LightSheen startFrame={72} duration={30} borderRadius={20} />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700, color: COLORS.inkMuted }}>
                      LOCK #7 (aUSD / wETH LP · 46.91 ALLP) · LIVE DEBT
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontFamily: FONTS.display,
                        fontSize: 38,
                        fontWeight: 800,
                        color: COLORS.inkPrimary,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {debtVal.toFixed(6)} <span style={{ fontSize: 20, color: COLORS.brand }}>aUSD</span>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700, color: COLORS.emerald }}>
                      AUTO-REPAID FROM LP FEES
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontFamily: FONTS.mono,
                        fontSize: 22,
                        fontWeight: 800,
                        color: COLORS.emerald,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      +{repaidVal.toFixed(6)} aUSD
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 12, height: 10, borderRadius: 999, background: "rgba(8, 71, 247, 0.12)", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${barPct.toFixed(1)}%`,
                      borderRadius: 999,
                      background: `linear-gradient(90deg, ${COLORS.emerald}, ${COLORS.brand})`,
                    }}
                  />
                </div>
              </div>

              {/* 4 Self-Repaying Steps */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                {LOOP_STEPS.map((st, idx) => {
                  const sp = spring({ frame: Math.max(0, frame - (48 + idx * 14)), fps, config: SNAPPY_SPRING });
                  return (
                    <div
                      key={st.step}
                      style={{
                        padding: "14px 16px",
                        borderRadius: 16,
                        background: COLORS.bgCard,
                        border: `1px solid ${COLORS.borderBrand}`,
                        boxShadow: "0 6px 18px rgba(8, 71, 247, 0.06)",
                        opacity: interpolate(sp, [0, 1], [0, 1]),
                        transform: `translate3d(0, ${interpolate(sp, [0, 1], [18, 0]).toFixed(1)}px, 0)`,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 800, color: COLORS.brand }}>
                          STEP {st.step}
                        </span>
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: COLORS.bgIce,
                            fontFamily: FONTS.mono,
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: COLORS.azure,
                          }}
                        >
                          {st.badge}
                        </span>
                      </div>
                      <div style={{ marginTop: 6, fontFamily: FONTS.display, fontSize: 16, fontWeight: 700, color: COLORS.inkPrimary }}>
                        {st.title}
                      </div>
                      <div style={{ marginTop: 3, fontFamily: FONTS.sans, fontSize: 13, color: COLORS.inkMuted, lineHeight: 1.35 }}>
                        {st.desc}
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
