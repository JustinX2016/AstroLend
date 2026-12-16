import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { ArtworkFrame, LightSheen, RevealLine, SceneEnvelope, TargetBeacon } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

export const Scene4HighlightLoop: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const rewindStart = Math.round(durationInFrames * 0.53);
  const isReversing = frame >= rewindStart;

  const camScale = interpolate(
    frame,
    [0, rewindStart - 10, durationInFrames],
    [0.985, 1.032, 1.005],
    { easing: CINEMA_EASE, extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  // Forward 1.0x -> 3.0x then reverse rewind 3.0x -> 1.0x
  const leverage = !isReversing
    ? interpolate(frame, [28, rewindStart - 20], [1.0, 3.0], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : interpolate(frame, [rewindStart, durationInFrames - 40], [3.0, 1.0], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  const gaugePct = ((leverage - 1.0) / 2.0) * 100;
  const packetProg = !isReversing
    ? ((frame - 24) % 45) / 45
    : 1 - (((frame - rewindStart) % 40) / 40);

  const rewindBannerP = spring({
    frame: Math.max(0, frame - rewindStart),
    fps,
    config: SNAPPY_SPRING,
  });

  const txBannerP = spring({ frame: Math.max(0, frame - 80), fps, config: HERO_SPRING });

  const flowNodes = [
    { title: "1. Adena 1-Popup", sub: "1,000 sALP" },
    { title: "2. 0.05% Flash Loan", sub: "+2,000 aUSD" },
    { title: "3. Swap Desk 20bps", sub: "2,000 aUSD → sALP" },
    { title: "4. Core Supply & Borrow", sub: "3.0x Collateralized" },
  ];

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} rotateY={isReversing ? 1.1 : -1.0} driftAmp={2.6}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "0.98fr 1.02fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: Flash-Loop 3D Artwork + Verified Onyx-1 TX Proof */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <ArtworkFrame
                src="assets/feature-loop.jpg"
                badge={
                  isReversing
                    ? "HIGHLIGHT 02 · ◀◀ REVERSE 1-CLICK UNWIND"
                    : "HIGHLIGHT 02 · ▶▶ 1-CLICK FLASH LOOP (UP TO 3x)"
                }
                caption="router_v1.LeverageLong ↔ router_v1.Deleverage"
                delay={6}
                width="100%"
                height={500}
                kenBurnsScale={isReversing ? [1.08, 1.01] : [1.01, 1.08]}
              >
                <TargetBeacon
                  xPct={28}
                  yPct={38}
                  num="0.05%"
                  label="Zero-Capital Flash Loan"
                  delay={30}
                  align="right"
                />
                <TargetBeacon
                  xPct={68}
                  yPct={64}
                  num="20bps"
                  label={isReversing ? "Reverse Slippage Guard" : "Atomic Swap Desk"}
                  delay={64}
                  align="left"
                  accent={isReversing ? COLORS.azure : COLORS.brand}
                />
              </ArtworkFrame>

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
                  opacity: interpolate(txBannerP, [0, 1], [0, 1]),
                }}
              >
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.emerald }}>
                    ✓ LIVE ONYX-1 ATOMIC PROOF · HEIGHT 1,867,405
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                    999.99 sALP Collateral · 500.25 aUSD Debt · Single Adena Tx
                  </div>
                </div>
                <div style={{ fontFamily: FONTS.mono, fontSize: 12.5, fontWeight: 700, color: COLORS.brand }}>
                  SetAuth(true→false)
                </div>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Forward Loop <-> Reverse Unwind Interactive Motion Visualizer */}
          <ParallaxLayer depth={1.15}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  ATOMIC ROUTER · FORWARD LOOP & REVERSE UNWIND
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
                  Scale to <span style={{ color: COLORS.brand }}>3.0x</span> or Unwind Cleanly in One Click
                </h2>
              </RevealLine>

              {/* Dynamic Mode Banner */}
              <div
                style={{
                  padding: "16px 22px",
                  borderRadius: 20,
                  background: isReversing
                    ? "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)"
                    : "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
                  border: `1.5px solid ${isReversing ? COLORS.brand : COLORS.borderBrand}`,
                  boxShadow: CARD_SHADOW,
                  display: "flex",
                  flexDirection: "column",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span
                    style={{
                      padding: "5px 14px",
                      borderRadius: 999,
                      background: isReversing ? COLORS.brand : COLORS.inkPrimary,
                      color: "#ffffff",
                      fontFamily: FONTS.mono,
                      fontSize: 12.5,
                      fontWeight: 700,
                    }}
                  >
                    {isReversing ? "◀◀ REVERSE UNWIND ACTIVE" : "▶▶ FLASH-LOOP SCALING ACTIVE"}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.display,
                      fontSize: 36,
                      fontWeight: 800,
                      color: COLORS.brand,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {leverage.toFixed(2)}x
                  </span>
                </div>

                {/* Progress Bar */}
                <div
                  style={{
                    height: 12,
                    borderRadius: 999,
                    background: "rgba(8, 71, 247, 0.12)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.max(4, gaugePct).toFixed(1)}%`,
                      borderRadius: 999,
                      background: `linear-gradient(90deg, ${COLORS.sky}, ${COLORS.brand})`,
                    }}
                  />
                </div>

                {/* Animated Packet Flow Nodes */}
                <div style={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, paddingTop: 6 }}>
                  {flowNodes.map((n, idx) => (
                    <div
                      key={n.title}
                      style={{
                        padding: "12px 10px",
                        borderRadius: 14,
                        background: COLORS.bgCanvas,
                        border: `1px solid ${COLORS.borderBrand}`,
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontFamily: FONTS.display, fontSize: 13, fontWeight: 700, color: COLORS.inkPrimary }}>
                        {n.title}
                      </div>
                      <div style={{ marginTop: 4, fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brandMid }}>
                        {n.sub}
                      </div>
                    </div>
                  ))}
                  {/* Moving Packet Indicator Dot */}
                  <div
                    style={{
                      position: "absolute",
                      top: 2,
                      left: `${(packetProg * 92 + 4).toFixed(1)}%`,
                      width: 14,
                      height: 14,
                      borderRadius: "50%",
                      background: isReversing ? COLORS.azure : COLORS.brand,
                      border: "2.5px solid #ffffff",
                      boxShadow: `0 0 14px ${COLORS.brand}`,
                      transform: "translate(-50%, -50%)",
                    }}
                  />
                </div>
              </div>

              {/* Dual Unwind Exit Options */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 16,
                  opacity: isReversing ? interpolate(rewindBannerP, [0, 1], [0.35, 1]) : 0.85,
                  transform: `translate3d(0, ${isReversing ? interpolate(rewindBannerP, [0, 1], [10, 0]).toFixed(1) : "0"}px, 0)`,
                }}
              >
                <div
                  style={{
                    position: "relative",
                    padding: "16px 20px",
                    borderRadius: 18,
                    background: COLORS.bgCard,
                    border: `1.5px solid ${isReversing ? COLORS.brand : COLORS.borderBrand}`,
                    boxShadow: CARD_SHADOW,
                    overflow: "hidden",
                  }}
                >
                  {isReversing && <LightSheen startFrame={rewindStart + 4} duration={24} borderRadius={18} />}
                  <div style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700, color: COLORS.brand }}>
                    UNWIND MODE A
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 18, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Close to aUSD
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted }}>
                    Swaps freed collateral straight into stable aUSD in your wallet.
                  </div>
                </div>
                <div
                  style={{
                    position: "relative",
                    padding: "16px 20px",
                    borderRadius: 18,
                    background: COLORS.bgCard,
                    border: `1.5px solid ${isReversing ? COLORS.azure : COLORS.borderBrand}`,
                    boxShadow: CARD_SHADOW,
                    overflow: "hidden",
                  }}
                >
                  {isReversing && <LightSheen startFrame={rewindStart + 10} duration={24} borderRadius={18} />}
                  <div style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 700, color: COLORS.azure }}>
                    UNWIND MODE B
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 18, fontWeight: 700, color: COLORS.inkPrimary }}>
                    Repay & Keep Collateral
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted }}>
                    De-risks debt ratio while returning unlocked sALP / GNOT / wETH.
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
