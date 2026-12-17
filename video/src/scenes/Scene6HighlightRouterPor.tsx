import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { RouterPorStage } from "../components/MotionVisuals";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

export const Scene6HighlightRouterPor: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.026], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const splitFrame = Math.round(durationInFrames * 0.48);
  const tripStart = splitFrame + Math.round((durationInFrames - splitFrame) * 0.25);
  const restoreStart = splitFrame + Math.round((durationInFrames - splitFrame) * 0.68);
  const isPorPhase = frame >= splitFrame;
  const isPaused = isPorPhase && frame >= tripStart && frame < restoreStart;

  const opsP = spring({ frame: Math.max(0, frame - 75), fps, config: HERO_SPRING });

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
          {/* Left: Dual-Phase Animated Router & PoR Stage + Security Ops Strip */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RouterPorStage height={505} />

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
                  opacity: interpolate(opsP, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(opsP, [0, 1], [16, 0]).toFixed(1)}px, 0)`,
                  overflow: "hidden",
                }}
              >
                <LightSheen startFrame={88} duration={28} borderRadius={18} />
                <div style={{ borderRight: `1px solid ${COLORS.border}`, paddingRight: 14 }}>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                    MULTI-WAVE SECURITY HARDENED
                  </div>
                  <div style={{ marginTop: 3, fontFamily: FONTS.sans, fontSize: 14, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Inflation-safe shares & bounded sweeps
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.emerald }}>
                    24/7 KEEPER & SOLVENCY PROVER
                  </div>
                  <div style={{ marginTop: 3, fontFamily: FONTS.sans, fontSize: 14, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Live invariant & TTL sweep automation
                  </div>
                </div>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Editorial Headline + Dual-Panel Router & PoR Breakdown */}
          <ParallaxLayer depth={1.14}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  1-CLICK ATOMIC ROUTER & POR CIRCUIT BREAKERS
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
                  1-Click Atomic Loops.{" "}
                  <span style={{ color: COLORS.brand }}>One-Block Bridge Protection.</span>
                </h2>
              </RevealLine>

              {/* Top Panel: 1-Click Loop <-> Reverse Unwind */}
              <div
                style={{
                  padding: "18px 20px",
                  borderRadius: 20,
                  background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
                  border: `1.5px solid ${!isPorPhase ? COLORS.brand : COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 800, color: COLORS.brand }}>
                    ROUTER_V3 · SINGLE ADENA POPUP
                  </span>
                  <span
                    style={{
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: COLORS.bgIce,
                      fontFamily: FONTS.mono,
                      fontSize: 11,
                      fontWeight: 700,
                      color: COLORS.azure,
                    }}
                  >
                    0.05% Flash Loan + Swap Desk
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div style={{ padding: "12px 14px", borderRadius: 14, background: COLORS.bgCanvas, border: `1px solid ${COLORS.borderBrand}` }}>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.brand }}>
                      ▶▶ LOOP UP TO 3.0X
                    </div>
                    <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 16.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                      Close to aUSD
                    </div>
                    <div style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.inkMuted }}>
                      Swap freed collateral into aUSD cleanly in one tx.
                    </div>
                  </div>
                  <div style={{ padding: "12px 14px", borderRadius: 14, background: COLORS.bgCanvas, border: `1px solid ${COLORS.borderBrand}` }}>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.azure }}>
                      ◀◀ REVERSE UNWIND
                    </div>
                    <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 16.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                      Keep Collateral
                    </div>
                    <div style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.inkMuted }}>
                      De-risk debt ratio & withdraw unlocked GNOT / stGNOT.
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Panel: PoR Circuit Breaker Isolation */}
              <div
                style={{
                  padding: "18px 20px",
                  borderRadius: 20,
                  background: COLORS.bgCard,
                  border: `1.5px solid ${isPaused ? COLORS.amber : isPorPhase ? COLORS.emerald : COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 800, color: COLORS.inkPrimary }}>
                    POR_V2 ISOLATION GUARD
                  </span>
                  <span
                    style={{
                      padding: "3px 10px",
                      borderRadius: 999,
                      background: isPaused ? COLORS.amberSoft : COLORS.emeraldSoft,
                      fontFamily: FONTS.mono,
                      fontSize: 11,
                      fontWeight: 800,
                      color: isPaused ? COLORS.amber : COLORS.emerald,
                    }}
                  >
                    {isPaused ? "CIRCUIT BREAKER ACTIVE" : "MULTI-SIGNER QUORUM HEALTHY"}
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                  <div
                    style={{
                      padding: "11px 12px",
                      borderRadius: 14,
                      background: isPaused ? COLORS.roseSoft : COLORS.emeraldSoft,
                      border: `1px solid ${isPaused ? COLORS.rose : COLORS.emerald}`,
                    }}
                  >
                    <div style={{ fontFamily: FONTS.mono, fontSize: 10.5, fontWeight: 700, color: isPaused ? COLORS.rose : COLORS.emerald }}>
                      BRIDGED BORROW
                    </div>
                    <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 15.5, fontWeight: 800, color: COLORS.inkPrimary }}>
                      {isPaused ? "BLOCKED (1 Blk)" : "Active & Backed"}
                    </div>
                  </div>
                  <div style={{ padding: "11px 12px", borderRadius: 14, background: COLORS.emeraldSoft, border: `1px solid ${COLORS.emerald}` }}>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 10.5, fontWeight: 700, color: COLORS.emerald }}>
                      REPAYMENTS
                    </div>
                    <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 15.5, fontWeight: 800, color: COLORS.inkPrimary }}>
                      Always Open
                    </div>
                  </div>
                  <div style={{ padding: "11px 12px", borderRadius: 14, background: COLORS.emeraldSoft, border: `1px solid ${COLORS.emerald}` }}>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 10.5, fontWeight: 700, color: COLORS.emerald }}>
                      STGNOT & GNOT
                    </div>
                    <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 15.5, fontWeight: 800, color: COLORS.inkPrimary }}>
                      100% Unaffected
                    </div>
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
