import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { TtlSweeperStage } from "../components/MotionVisuals";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const SWEEP_CALLOUTS = [
  {
    num: "01",
    title: "Attach TTL to Ephemeral Data",
    desc: "Any realm tags filled orders, finished games, or expired posts via p/.../ttl_v2.",
    tag: "LIVE PACKAGE",
  },
  {
    num: "02",
    title: "Escalating Dutch-Auction Bounty",
    desc: "bounty_dutch_v2 discovers the minimum market gas-plus-margin fee to clean expired state.",
    tag: "MARKET PRICED",
  },
  {
    num: "03",
    title: "Zero Trapped State Bloat",
    desc: "Unlocked GNOT deposits return directly to Storage Vault LPs while keeping Gno.land lean.",
    tag: "SELF-CLEANING",
  },
];

export const Scene4HighlightTtlSweeper: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.028], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const reclaimedGnot = interpolate(frame, [45, Math.round(durationInFrames * 0.72)], [0, 142.8], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const sweptCount = Math.round(
    interpolate(frame, [45, Math.round(durationInFrames * 0.72)], [0, 9], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })
  );

  const badgeP = spring({ frame: Math.max(0, frame - 85), fps, config: SNAPPY_SPRING });

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} rotateY={-0.9} driftAmp={2.4}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "0.98fr 1.02fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: Expiring State Grid & Sweeper Beam Stage */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <TtlSweeperStage height={505} />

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
                  opacity: interpolate(badgeP, [0, 1], [0, 1]),
                }}
              >
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.emerald }}>
                    ✓ PERMISSIONLESS GARBAGE COLLECTION MARKET
                  </div>
                  <div style={{ marginTop: 3, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                    Anyone can prune expired TTL state & earn instant GNOT bounties
                  </div>
                </div>
                <span
                  style={{
                    padding: "6px 12px",
                    borderRadius: 10,
                    background: COLORS.bgIce,
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    fontWeight: 800,
                    color: COLORS.brand,
                    whiteSpace: "nowrap",
                  }}
                >
                  TTL_V2 LIVE
                </span>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Editorial Headline + Live Sweeper Telemetry + 3 Callout Cards */}
          <ParallaxLayer depth={1.15}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  EXPIRING STATE & DUTCH-AUCTION SWEEPERS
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
                  Automated State Hygiene Paid by{" "}
                  <span style={{ color: COLORS.brand }}>Dutch Auctions</span>
                </h2>
              </RevealLine>

              {/* Live Animated Reclaimed Telemetry Strip */}
              <div
                style={{
                  position: "relative",
                  padding: "16px 22px",
                  borderRadius: 20,
                  background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
                  border: `1.5px solid ${COLORS.brand}`,
                  boxShadow: CARD_SHADOW,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr 1fr",
                  gap: 14,
                  overflow: "hidden",
                }}
              >
                <LightSheen startFrame={70} duration={28} borderRadius={20} />
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.inkMuted }}>
                    ACTIVE TTL ENTRIES
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 30, fontWeight: 800, color: COLORS.inkPrimary }}>
                    12
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.brand }}>
                    EXPIRED & SWEPT
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 30, fontWeight: 800, color: COLORS.brand, fontVariantNumeric: "tabular-nums" }}>
                    {sweptCount} / 9
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.emerald }}>
                    RECLAIMED TO VAULT
                  </div>
                  <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 30, fontWeight: 800, color: COLORS.emerald, fontVariantNumeric: "tabular-nums" }}>
                    +{reclaimedGnot.toFixed(1)} GNOT
                  </div>
                </div>
              </div>

              {/* 3 Architectural Callouts */}
              <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                {SWEEP_CALLOUTS.map((c, idx) => {
                  const sp = spring({ frame: Math.max(0, frame - (40 + idx * 14)), fps, config: HERO_SPRING });
                  return (
                    <div
                      key={c.num}
                      style={{
                        padding: "14px 18px",
                        borderRadius: 16,
                        background: COLORS.bgCard,
                        border: `1.2px solid ${COLORS.borderBrand}`,
                        boxShadow: "0 6px 18px rgba(8, 71, 247, 0.06)",
                        opacity: interpolate(sp, [0, 1], [0, 1]),
                        transform: `translate3d(0, ${interpolate(sp, [0, 1], [18, 0]).toFixed(1)}px, 0)`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 16,
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 800, color: COLORS.brand }}>
                            {c.num}
                          </span>
                          <span style={{ fontFamily: FONTS.display, fontSize: 16.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                            {c.title}
                          </span>
                        </div>
                        <div style={{ marginTop: 3, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted }}>
                          {c.desc}
                        </div>
                      </div>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          background: COLORS.bgIce,
                          fontFamily: FONTS.mono,
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: COLORS.azure,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {c.tag}
                      </span>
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
