import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CameraRig, ParallaxLayer } from "../components/CameraRig";
import { LightSheen, RevealLine, SceneEnvelope } from "../components/MotionEffects";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SHADOW, HERO_SPRING } from "../design";
import { TRANSITION_FRAMES } from "../timeline.generated";

const STEPS = [
  {
    num: "01",
    title: "Import ttl_v2 in Any Gno Realm",
    desc: "Tag ephemeral records with expiration deadlines for sponsored deposits & open sweeping.",
    cmd: `ttl_v2.SetWithTTL(key, bytes, ttl)`,
  },
  {
    num: "02",
    title: "Install @astrolend/sdk",
    desc: "Zero-dependency TypeScript client to mint stGNOT, borrow aUSD, and query Storage Markets.",
    cmd: "npm i @astrolend/sdk",
  },
  {
    num: "03",
    title: "1-Popup Adena Execution",
    desc: "Pull signed AstroOracle bundles automatically and execute lending flows in one wallet confirm.",
    cmd: "executeManifest(window.adena, tx)",
  },
];

const CODE_LINES = [
  `// 1. Gno Realm: Enable Expiring State & Sponsored Storage`,
  `import "gno.land/p/nym-astro000/astrolend_beta/ttl_v2"`,
  ``,
  `ttl_v2.Record(registryKey, stateBytes, blockHeight + 17_280)`,
  `// Expired entries pruned cleanly by permissionless sweepers`,
  ``,
  `// 2. TypeScript SDK: Mint stGNOT & Borrow aUSD in 1 Popup`,
  `import { AstroLendClient, executeManifest } from "@astrolend/sdk";`,
  ``,
  `const client = new AstroLendClient({ network: "onyx" });`,
  `const mintTx = client.buildMintStGnotTx({ caller, ugnotAmt: 50_000_000n });`,
  `await executeManifest(window.adena, mintTx);`,
  ``,
  `const borrowTx = await client.withFreshPrice("STGNOT/USD", (obs) =>`,
  `  client.buildSupplyAndBorrowTx({ caller, collateralAmt: 45_000_000n,`,
  `    borrowAusdAmt: 20_000_000n, packedObs: obs })`,
  `);`,
];

export const Scene7DevGuide: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const camScale = interpolate(frame, [0, durationInFrames], [0.99, 1.022], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const ideP = spring({ frame: Math.max(0, frame - 18), fps, config: HERO_SPRING });
  const visibleLines = Math.min(
    CODE_LINES.length,
    Math.floor(interpolate(frame, [24, 185], [2, CODE_LINES.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }))
  );
  const cursorBlink = Math.floor(frame / 12) % 2 === 0 ? 1 : 0;

  return (
    <SceneEnvelope transitionFrames={TRANSITION_FRAMES}>
      <CameraRig scale={camScale} rotateY={-0.65} driftAmp={2.2}>
        <AbsoluteFill
          style={{
            display: "grid",
            gridTemplateColumns: "0.92fr 1.08fr",
            gap: 44,
            alignItems: "center",
            padding: "92px 68px 118px",
          }}
        >
          {/* Left: 3 Integration Steps & Open Endpoints */}
          <ParallaxLayer depth={0.95}>
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <RevealLine delay={8}>
                <div style={{ fontFamily: FONTS.mono, fontSize: 13.5, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.08em" }}>
                  DEVELOPER GUIDE · BUILD ON GNO.LAND IN MINUTES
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
                  Live <span style={{ color: COLORS.brand }}>ttl_v2 Package</span> & Zero-Dependency SDK
                </h2>
              </RevealLine>

              <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 6 }}>
                {STEPS.map((s, idx) => {
                  const sp = spring({ frame: Math.max(0, frame - (28 + idx * 18)), fps, config: HERO_SPRING });
                  return (
                    <div
                      key={s.num}
                      style={{
                        position: "relative",
                        padding: "17px 20px",
                        borderRadius: 20,
                        background: COLORS.bgCard,
                        border: `1.5px solid ${COLORS.borderBrand}`,
                        boxShadow: CARD_SHADOW,
                        opacity: interpolate(sp, [0, 0.35, 1], [0, 1, 1]),
                        transform: `translate3d(0, ${interpolate(sp, [0, 1], [24, 0]).toFixed(1)}px, 0)`,
                        overflow: "hidden",
                      }}
                    >
                      <LightSheen startFrame={38 + idx * 18} duration={24} borderRadius={20} />
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                        <span style={{ fontFamily: FONTS.display, fontSize: 17.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                          <span style={{ color: COLORS.brand, fontFamily: FONTS.mono, marginRight: 10 }}>{s.num}</span>
                          {s.title}
                        </span>
                        <code
                          style={{
                            padding: "4px 9px",
                            borderRadius: 8,
                            background: COLORS.bgIce,
                            fontFamily: FONTS.mono,
                            fontSize: 11,
                            fontWeight: 700,
                            color: COLORS.brand,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {s.cmd}
                        </code>
                      </div>
                      <div style={{ marginTop: 6, fontFamily: FONTS.sans, fontSize: 14, color: COLORS.inkMuted, lineHeight: 1.4 }}>
                        {s.desc}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Public Endpoints Bar */}
              <div
                style={{
                  padding: "13px 18px",
                  borderRadius: 16,
                  background: COLORS.bgIce,
                  border: `1px solid ${COLORS.borderBrand}`,
                  fontFamily: FONTS.mono,
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: COLORS.brandDeep,
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span>GET /api/indexer/v1/overview</span>
                <span>·</span>
                <span>GET /api/solvency/solvency</span>
              </div>
            </div>
          </ParallaxLayer>

          {/* Right: Sleek High-Contrast Code Editor Window */}
          <ParallaxLayer depth={1.1}>
            <div
              style={{
                borderRadius: 24,
                background: COLORS.bgCard,
                border: `1.5px solid ${COLORS.borderBrandStrong}`,
                boxShadow: HERO_SHADOW,
                padding: 12,
                opacity: interpolate(ideP, [0, 0.35, 1], [0, 1, 1]),
                transform: `translate3d(0, ${interpolate(ideP, [0, 1], [32, 0]).toFixed(1)}px, 0)`,
              }}
            >
              <div
                style={{
                  borderRadius: 16,
                  background: COLORS.bgCode,
                  overflow: "hidden",
                }}
              >
                {/* Window Chrome Header */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "13px 20px",
                    background: "#1e293b",
                    borderBottom: "1px solid rgba(148, 163, 184, 0.16)",
                  }}
                >
                  <div style={{ display: "flex", gap: 8 }}>
                    <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#f87171" }} />
                    <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#fbbf24" }} />
                    <span style={{ width: 11, height: 11, borderRadius: "50%", background: "#34d399" }} />
                  </div>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 12.5, color: "#cbd5e1", fontWeight: 600 }}>
                    gno-ttl & @astrolend/sdk · gnoland-1
                  </span>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 11.5, color: "#38bdf8", fontWeight: 700 }}>
                    GNO + TS
                  </span>
                </div>

                {/* Animated Code Lines */}
                <div style={{ padding: "20px 24px", fontFamily: FONTS.mono, fontSize: 13.8, lineHeight: 1.58 }}>
                  {CODE_LINES.slice(0, visibleLines).map((ln, idx) => {
                    const isComment = ln.trim().startsWith("//");
                    const isLastVisible = idx === visibleLines - 1;
                    return (
                      <div key={idx} style={{ display: "flex", gap: 16, minHeight: 21 }}>
                        <span style={{ width: 22, color: "#475569", textAlign: "right", userSelect: "none" }}>
                          {idx + 1}
                        </span>
                        <span
                          style={{
                            color: isComment ? "#38bdf8" : ln.includes("import") || ln.includes("const") || ln.includes("await") ? "#93c5fd" : "#f1f5f9",
                            whiteSpace: "pre",
                          }}
                        >
                          {ln}
                          {isLastVisible && visibleLines < CODE_LINES.length && (
                            <span
                              style={{
                                display: "inline-block",
                                width: 8,
                                height: 16,
                                marginLeft: 4,
                                verticalAlign: "middle",
                                background: "#38bdf8",
                                opacity: cursorBlink,
                              }}
                            />
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </ParallaxLayer>
        </AbsoluteFill>
      </CameraRig>
    </SceneEnvelope>
  );
};
