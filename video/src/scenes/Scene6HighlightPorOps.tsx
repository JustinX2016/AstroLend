import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { ArtworkFrame, LightSheen, RevealLine, SceneEnvelope, TargetBeacon } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

export const Scene6HighlightPorOps: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.026], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Live PoR Drill Phase: Healthy [0..0.34] -> Paused Isolation [0.34..0.70] -> Restored [0.70..1.0]
  const tripStart = Math.round(durationInFrames * 0.34);
  const restoreStart = Math.round(durationInFrames * 0.68);
  const isPaused = frame >= tripStart && frame < restoreStart;
  const isRestored = frame >= restoreStart;

  const keeperP = spring({ frame: Math.max(0, frame - 90), fps, config: HERO_SPRING });
  const drillCardP = spring({ frame: Math.max(0, frame - 32), fps, config: SNAPPY_SPRING });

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
          {/* Left: PoR Security Shield Illustration */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <ArtworkFrame
                src="assets/feature-por.jpg"
                badge="HIGHLIGHT 04 · PROOF OF RESERVE & LIVE OPS"
                caption="por_v2 Circuit Breaker + 24/7 Keeper & Watchdog"
                delay={6}
                width="100%"
                height={500}
              >
                <TargetBeacon xPct={46} yPct={32} num="3/4" label="Ed25519 Signed Reserve Quorum" delay={28} align="right" />
                <TargetBeacon
                  xPct={70}
                  yPct={70}
                  num="PoR"
                  label={isPaused ? "WETH_BRIDGE Isolated!" : "100.8% Backing Healthy"}
                  delay={56}
                  align="left"
                  accent={isPaused ? COLORS.amber : COLORS.emerald}
                />
              </ArtworkFrame>

              {/* Live Keeper & Watchdog Proof Banner */}
              <div
                style={{
                  position: "relative",
                  padding: "16px 22px",
                  borderRadius: 18,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 16,
                  opacity: interpolate(keeperP, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(keeperP, [0, 1], [16, 0]).toFixed(1)}px, 0)`,
                  overflow: "hidden",
                }}
              >
                <LightSheen startFrame={100} duration={28} borderRadius={18} />
                <div style={{ borderRight: `1px solid ${COLORS.border}`, paddingRight: 14 }}>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                    ISOLATED LIVE KEEPER (DRY_RUN=FALSE)
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Cleared ALP/aUSD drill debt in <span style={{ color: COLORS.brand }}>12s</span>
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.emerald }}>
                    AUTO-HEALING VPS WATCHDOG
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                    4/4 Invariants + 60s service recovery
                  </div>
                </div>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Live PoR Circuit Breaker Isolation Drill Visualizer */}
          <ParallaxLayer depth={1.15}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  LIVE ONYX CHAOS DRILL · BRIDGE ISOLATION & SOLVENCY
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
                  Instant <span style={{ color: COLORS.brand }}>Bridge Pause</span> Without Halting Healthy Markets
                </h2>
              </RevealLine>

              {/* Animated PoR State Panel */}
              <div
                style={{
                  padding: "20px 24px",
                  borderRadius: 22,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${isPaused ? COLORS.amber : COLORS.brand}`,
                  boxShadow: CARD_SHADOW,
                  opacity: interpolate(drillCardP, [0, 1], [0, 1]),
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 800, color: COLORS.inkPrimary }}>
                    por_v2.SetReserveManualPause("WETH_BRIDGE", {isPaused ? "true" : "false"})
                  </span>
                  <span
                    style={{
                      padding: "4px 12px",
                      borderRadius: 999,
                      background: isPaused ? COLORS.amberSoft : COLORS.emeraldSoft,
                      color: isPaused ? COLORS.amber : COLORS.emerald,
                      fontFamily: FONTS.mono,
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  >
                    {isPaused ? "CIRCUIT BREAKER ACTIVE" : isRestored ? "✓ RESTORED HEALTHY" : "✓ BACKING 100.80%"}
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: 16,
                      background: isPaused ? COLORS.roseSoft : COLORS.emeraldSoft,
                      border: `1px solid ${isPaused ? COLORS.rose : COLORS.emerald}`,
                    }}
                  >
                    <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: isPaused ? COLORS.rose : COLORS.emerald }}>
                      wETH / aUSD BORROW
                    </div>
                    <div style={{ marginTop: 6, fontFamily: FONTS.display, fontSize: 17, fontWeight: 800, color: COLORS.inkPrimary }}>
                      {isPaused ? "BLOCKED (1 Blk)" : "Active & Healthy"}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: 16,
                      background: COLORS.emeraldSoft,
                      border: `1px solid ${COLORS.emerald}`,
                    }}
                  >
                    <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.emerald }}>
                      wETH REPAYMENTS
                    </div>
                    <div style={{ marginTop: 6, fontFamily: FONTS.display, fontSize: 17, fontWeight: 800, color: COLORS.inkPrimary }}>
                      Always Open
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "14px",
                      borderRadius: 16,
                      background: COLORS.emeraldSoft,
                      border: `1px solid ${COLORS.emerald}`,
                    }}
                  >
                    <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.emerald }}>
                      GNOT & ALLP MARKETS
                    </div>
                    <div style={{ marginTop: 6, fontFamily: FONTS.display, fontSize: 17, fontWeight: 800, color: COLORS.inkPrimary }}>
                      Unaffected 100%
                    </div>
                  </div>
                </div>
              </div>

              {/* Dual Bridge Backing Strip */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div
                  style={{
                    padding: "16px 20px",
                    borderRadius: 18,
                    background: COLORS.bgCard,
                    border: `1.5px solid ${COLORS.borderBrand}`,
                    boxShadow: CARD_SHADOW,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700 }}>
                    <span style={{ color: COLORS.brand }}>WETH_BRIDGE</span>
                    <span style={{ color: isPaused ? COLORS.amber : COLORS.emerald }}>100.80% Backed</span>
                  </div>
                  <div style={{ marginTop: 6, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted }}>
                    Solvency monitor alerts in 6s & verifies 0 bad debt.
                  </div>
                </div>
                <div
                  style={{
                    padding: "16px 20px",
                    borderRadius: 18,
                    background: COLORS.bgCard,
                    border: `1.5px solid ${COLORS.borderBrand}`,
                    boxShadow: CARD_SHADOW,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700 }}>
                    <span style={{ color: COLORS.brand }}>IBCUSDC_BRIDGE</span>
                    <span style={{ color: COLORS.emerald }}>101.00% Backed</span>
                  </div>
                  <div style={{ marginTop: 6, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted }}>
                    Guards AUSD/USD $1.00 peg against $0.985 depeg floor.
                  </div>
                </div>
              </div>
            </div>
          </ParallaxLayer>
        </AbsoluteFill>
      </CameraRig>
    </SceneEnvelope>
  );
};
