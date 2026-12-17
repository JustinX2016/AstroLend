import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { LightSheen, RevealLine, SceneEnvelope, TokenBadge } from "../components/MotionEffects";
import { StorageVaultStage } from "../components/MotionVisuals";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const VAULT_PILLARS = [
  {
    step: "01",
    title: "Deposit GNOT → Mint stGNOT",
    desc: "Holders supply GNOT once into storage_vault_v2 and receive a liquid yield-bearing receipt.",
    badge: "Liquid GRC-20",
  },
  {
    step: "02",
    title: "Grant dApp Credit Lines",
    desc: "Onboarded realms tap pooled Storage Deposits without immobilizing treasury tokens.",
    badge: "Zero Lockup",
  },
  {
    step: "03",
    title: "Recurring aUSD / GNOT Fees",
    desc: "Builders pay predictable lease fees proportional only to actively used on-chain storage.",
    badge: "Usage Pricing",
  },
  {
    step: "04",
    title: "Reclaimed Deposits Grow NAV",
    desc: "Lease revenue and unlocked GNOT automatically compound the stGNOT exchange rate.",
    badge: "Real Yield",
  },
];

export const Scene3HighlightStorageVault: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.025], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const stripP = spring({ frame: Math.max(0, frame - 90), fps, config: SNAPPY_SPRING });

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
          {/* Left: Animated Liquid Vault Stage + Contract Proof Strip */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <StorageVaultStage height={505} />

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
                  opacity: interpolate(stripP, [0, 1], [0, 1]),
                  transform: `translate3d(0, ${interpolate(stripP, [0, 1], [16, 0]).toFixed(1)}px, 0)`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <TokenBadge symbol="STGNOT" size={34} />
                  <div>
                    <div style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.brand }}>
                      STORAGE PAYMASTER REALMS
                    </div>
                    <div style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 14.5, fontWeight: 600, color: COLORS.inkPrimary }}>
                      storage_vault_v2 + storage_grants_v2 + storage_registry
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    padding: "7px 13px",
                    borderRadius: 12,
                    background: COLORS.emeraldSoft,
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    fontWeight: 800,
                    color: COLORS.emerald,
                    whiteSpace: "nowrap",
                  }}
                >
                  0 UPFRONT LOCKUP
                </div>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Copy + 4 Storage Paymaster Flow Cards */}
          <ParallaxLayer depth={1.12}>
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  LIQUID STORAGE PAYMASTER & GRANTS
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
                  Pool GNOT. Sponsor dApps.{" "}
                  <span style={{ color: COLORS.brand }}>Earn Real Storage Yield.</span>
                </h2>
              </RevealLine>

              <RevealLine delay={26}>
                <p style={{ margin: 0, fontFamily: FONTS.sans, fontSize: 18.5, lineHeight: 1.48, color: COLORS.inkSecondary }}>
                  Builders scale games, social networks, and orderbooks using sponsored Storage Credit Lines while stGNOT captures real protocol-native yield.
                </p>
              </RevealLine>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 4 }}>
                {VAULT_PILLARS.map((item, idx) => {
                  const sp = spring({
                    frame: Math.max(0, frame - (38 + idx * 14)),
                    fps,
                    config: HERO_SPRING,
                  });
                  return (
                    <div
                      key={item.step}
                      style={{
                        position: "relative",
                        padding: "16px 18px",
                        borderRadius: 18,
                        background: COLORS.bgCard,
                        border: `1.5px solid ${COLORS.borderBrand}`,
                        boxShadow: CARD_SHADOW,
                        opacity: interpolate(sp, [0, 0.35, 1], [0, 1, 1]),
                        transform: `translate3d(0, ${interpolate(sp, [0, 1], [22, 0]).toFixed(1)}px, 0)`,
                        overflow: "hidden",
                      }}
                    >
                      <LightSheen startFrame={50 + idx * 14} duration={24} borderRadius={18} />
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 800, color: COLORS.brand }}>
                          {item.step}
                        </span>
                        <span
                          style={{
                            padding: "2px 9px",
                            borderRadius: 999,
                            background: COLORS.bgIce,
                            fontFamily: FONTS.mono,
                            fontSize: 10.5,
                            fontWeight: 700,
                            color: COLORS.azure,
                          }}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <div style={{ marginTop: 8, fontFamily: FONTS.display, fontSize: 16.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                        {item.title}
                      </div>
                      <div style={{ marginTop: 4, fontFamily: FONTS.sans, fontSize: 13.5, color: COLORS.inkMuted, lineHeight: 1.4 }}>
                        {item.desc}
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
