import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SHADOW, HERO_SPRING, SNAPPY_SPRING } from "../design";
import { LightSheen, TokenBadge } from "./MotionEffects";

interface StageFrameProps {
  badge: string;
  caption?: string;
  delay?: number;
  height?: number;
  statusTag?: string;
  statusColor?: string;
  children: React.ReactNode;
}

export const StageFrame: React.FC<StageFrameProps> = ({
  badge,
  caption,
  delay = 4,
  height = 510,
  statusTag = "GNOLAND-1 · ONYX-1",
  statusColor = COLORS.brand,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterP = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: HERO_SPRING,
  });
  const op = interpolate(enterP, [0, 0.35, 1], [0, 1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const yEnter = interpolate(enterP, [0, 1], [32, 0]);
  const floatY = Math.sin(frame * 0.025) * 4;
  const tiltY = Math.sin(frame * 0.018) * 1.15;

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height,
        borderRadius: 28,
        background: COLORS.bgCard,
        border: `1.5px solid ${COLORS.borderBrand}`,
        boxShadow: HERO_SHADOW,
        padding: 14,
        opacity: op,
        transform: `translate3d(0, ${(yEnter + floatY).toFixed(2)}px, 0) perspective(1400px) rotateY(${tiltY.toFixed(2)}deg)`,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      <div
        style={{
          position: "relative",
          flex: 1,
          borderRadius: 20,
          overflow: "hidden",
          background:
            "radial-gradient(ellipse 85% 75% at 50% 42%, #ffffff 0%, #f3f7ff 58%, #e8f0fe 100%)",
          border: `1px solid ${COLORS.borderBrand}`,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Subtle technical blueprint grid */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(to right, rgba(8, 71, 247, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(8, 71, 247, 0.045) 1px, transparent 1px)",
            backgroundSize: "38px 38px",
            pointerEvents: "none",
          }}
        />

        {/* Top Header Row inside Stage */}
        <div
          style={{
            position: "relative",
            zIndex: 4,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "13px 16px 6px",
          }}
        >
          <div
            style={{
              padding: "6px 14px",
              borderRadius: 999,
              background: "rgba(255, 255, 255, 0.96)",
              border: `1px solid ${COLORS.borderBrand}`,
              boxShadow: "0 6px 18px rgba(8, 71, 247, 0.08)",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontFamily: FONTS.mono,
              fontSize: 11.5,
              fontWeight: 700,
              color: statusColor,
              letterSpacing: "0.04em",
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: statusColor,
                boxShadow: `0 0 8px ${statusColor}`,
              }}
            />
            {badge}
          </div>

          <div
            style={{
              padding: "5px 11px",
              borderRadius: 999,
              background: "rgba(255, 255, 255, 0.88)",
              border: `1px solid ${COLORS.border}`,
              fontFamily: FONTS.mono,
              fontSize: 10.5,
              fontWeight: 700,
              color: COLORS.inkMuted,
            }}
          >
            {statusTag}
          </div>
        </div>

        {/* Main Animated Content Area */}
        <div style={{ position: "relative", zIndex: 3, flex: 1, padding: "6px 16px 14px", display: "flex", flexDirection: "column" }}>
          {children}
        </div>

        <LightSheen startFrame={delay + 18} duration={32} borderRadius={20} />
      </div>

      {caption && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "1px 8px 3px",
            fontFamily: FONTS.sans,
            fontSize: 13.5,
            fontWeight: 600,
            color: COLORS.inkSecondary,
          }}
        >
          <span>{caption}</span>
          <span style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 700, color: COLORS.emerald }}>
            ● LIVE VERIFIED
          </span>
        </div>
      )}
    </div>
  );
};

function quadPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

function linePoint(p0: [number, number], p1: [number, number], t: number): [number, number] {
  return [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
}

/**
 * 1. Center-Hub Two-Loop Animated Flywheel for Scene 2
 */
export const StorageFlywheelStage: React.FC<{ height?: number }> = ({ height = 510 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pCenter = spring({ frame: Math.max(0, frame - 8), fps, config: HERO_SPRING });
  const pNodes = spring({ frame: Math.max(0, frame - 18), fps, config: HERO_SPRING });
  const rotDeg = (frame * 0.75) % 360;

  // Packet positions (0..1 looping smoothly)
  const t1 = ((frame % 54) / 54);
  const t2 = (((frame + 22) % 54) / 54);
  const t3 = (((frame + 14) % 60) / 60);
  const t4 = (((frame + 32) % 58) / 58);
  const t5 = (((frame + 8) % 64) / 64);

  const ptDepToVault = linePoint([235, 110], [326, 178], t1);
  const ptVaultToDep = linePoint([326, 206], [235, 138], t2);
  const ptVaultToDapp = linePoint([494, 178], [585, 110], t3);
  const ptDappToSweep = linePoint([695, 152], [695, 242], t4);
  const ptSweepToVault = quadPoint([585, 316], [490, 316], [442, 254], t5);
  const ptVaultToLend = linePoint([338, 252], [235, 306], t2);

  // Brief bottleneck pulse early in scene, smoothly solved by flywheel
  const unlockProg = interpolate(frame, [35, 95], [0, 1], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const nodes = [
    {
      title: "GNOT Depositors",
      pill: "Real Storage Yield",
      sub: "Deposit GNOT · Mint stGNOT",
      accent: COLORS.brand,
      bg: COLORS.bgIce,
      left: 14,
      top: 34,
    },
    {
      title: "Gno.land dApps",
      pill: "Storage Grants",
      sub: "0 upfront GNOT · Lease fees",
      accent: COLORS.azure,
      bg: COLORS.skySoft,
      left: 602,
      top: 34,
    },
    {
      title: "AstroLend Core",
      pill: "Self-Repaying Loan",
      sub: "stGNOT collateral → aUSD",
      accent: COLORS.brandDeep,
      bg: COLORS.brandSoft,
      left: 14,
      top: 272,
    },
    {
      title: "Expiring State (TTL)",
      pill: unlockProg > 0.5 ? "Dutch-Auction Swept" : "Trapped State Pruned",
      sub: "Prune expired → Unlock GNOT",
      accent: COLORS.emerald,
      bg: COLORS.emeraldSoft,
      left: 602,
      top: 272,
    },
  ];

  return (
    <StageFrame
      badge="GNO STORAGE MARKET FLYWHEEL"
      caption="Liquid Storage Deposits ↔ Automated State Cleaning ↔ Self-Repaying Credit"
      height={height}
      statusTag="2-LOOP ENGINE"
    >
      <div style={{ position: "relative", flex: 1, width: "100%", height: "100%" }}>
        <svg viewBox="0 0 820 390" width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
          <defs>
            <marker id="arrBlue" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill={COLORS.brand} />
            </marker>
            <marker id="arrCyan" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill={COLORS.azure} />
            </marker>
            <marker id="arrEm" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
              <path d="M0,1 L7,4 L0,7 Z" fill={COLORS.emerald} />
            </marker>
          </defs>

          {/* Top-Left <-> Center */}
          <line x1="216" y1="98" x2="322" y2="174" stroke={COLORS.brand} strokeWidth="2.5" markerEnd="url(#arrBlue)" strokeOpacity="0.72" />
          <line x1="322" y1="204" x2="216" y2="128" stroke={COLORS.brandLight} strokeWidth="2.2" strokeDasharray="5 4" markerEnd="url(#arrBlue)" strokeOpacity="0.75" />

          {/* Center -> Top-Right */}
          <line x1="498" y1="174" x2="602" y2="98" stroke={COLORS.azure} strokeWidth="2.5" markerEnd="url(#arrCyan)" strokeOpacity="0.78" />
          <line x1="602" y1="128" x2="498" y2="204" stroke={COLORS.emerald} strokeWidth="2" strokeDasharray="5 4" markerEnd="url(#arrEm)" strokeOpacity="0.65" />

          {/* Top-Right -> Bottom-Right */}
          <line x1="704" y1="142" x2="704" y2="262" stroke={COLORS.azure} strokeWidth="2.5" markerEnd="url(#arrCyan)" strokeOpacity="0.78" />

          {/* Bottom-Right -> Center (Emerald Reclaim Curve) */}
          <path d="M 602 320 Q 492 320 442 252" fill="none" stroke={COLORS.emerald} strokeWidth="2.8" markerEnd="url(#arrEm)" strokeOpacity="0.85" />

          {/* Center -> Bottom-Left */}
          <line x1="336" y1="250" x2="216" y2="306" stroke={COLORS.brandDeep} strokeWidth="2.5" markerEnd="url(#arrBlue)" strokeOpacity="0.78" />

          {/* Animated Glowing Flow Packets */}
          <circle cx={ptDepToVault[0]} cy={ptDepToVault[1]} r="5.5" fill={COLORS.brand} stroke="#ffffff" strokeWidth="2" />
          <circle cx={ptVaultToDep[0]} cy={ptVaultToDep[1]} r="4.5" fill={COLORS.sky} stroke="#ffffff" strokeWidth="1.5" />
          <circle cx={ptVaultToDapp[0]} cy={ptVaultToDapp[1]} r="5.5" fill={COLORS.azure} stroke="#ffffff" strokeWidth="2" />
          <circle cx={ptDappToSweep[0]} cy={ptDappToSweep[1]} r="5" fill={COLORS.amber} stroke="#ffffff" strokeWidth="1.8" />
          <circle cx={ptSweepToVault[0]} cy={ptSweepToVault[1]} r="6" fill={COLORS.emerald} stroke="#ffffff" strokeWidth="2" />
          <circle cx={ptVaultToLend[0]} cy={ptVaultToLend[1]} r="5" fill={COLORS.brandDeep} stroke="#ffffff" strokeWidth="1.8" />

          {/* Flow Pill Labels placed cleanly in open channels */}
          <g fontFamily={FONTS.mono} fontSize="10" fontWeight="700" textAnchor="middle">
            <rect x="224" y="102" width="88" height="20" rx="6" fill="#ffffff" stroke={COLORS.borderBrand} />
            <text x="268" y="115" fill={COLORS.brand}>Deposit GNOT</text>

            <rect x="508" y="102" width="90" height="20" rx="6" fill="#ffffff" stroke={COLORS.borderBrand} />
            <text x="553" y="115" fill={COLORS.azure}>Sponsor State</text>

            <rect x="642" y="190" width="124" height="20" rx="6" fill="#ffffff" stroke={COLORS.borderBrand} />
            <text x="704" y="203" fill={COLORS.amber}>Expired State (TTL)</text>

            <rect x="444" y="308" width="128" height="20" rx="6" fill="#ffffff" stroke={COLORS.emerald} />
            <text x="508" y="321" fill={COLORS.emerald}>Reclaim Unlocked GNOT</text>

            <rect x="228" y="248" width="110" height="20" rx="6" fill="#ffffff" stroke={COLORS.borderBrand} />
            <text x="283" y="261" fill={COLORS.brandDeep}>stGNOT Collateral</text>
          </g>
        </svg>

        {/* Center Rotating Hub */}
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: `translate(-50%, -50%) scale(${interpolate(pCenter, [0, 1], [0.82, 1]).toFixed(4)})`,
            width: 184,
            height: 112,
            borderRadius: 22,
            background: "linear-gradient(145deg, #0847f7 0%, #1d4ed8 55%, #0284c7 100%)",
            boxShadow: "0 18px 42px rgba(8, 71, 247, 0.34)",
            border: "2px solid rgba(255, 255, 255, 0.72)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "10px 14px",
            color: "#ffffff",
            zIndex: 5,
          }}
        >
          <svg
            width="222"
            height="148"
            viewBox="0 0 222 148"
            style={{ position: "absolute", pointerEvents: "none", opacity: 0.42 }}
          >
            <rect
              x="6"
              y="6"
              width="210"
              height="136"
              rx="28"
              fill="none"
              stroke={COLORS.brand}
              strokeWidth="1.8"
              strokeDasharray="8 6"
              strokeDashoffset={-(frame * 0.9)}
            />
          </svg>
          <div style={{ fontFamily: FONTS.mono, fontSize: 10, fontWeight: 700, opacity: 0.88, letterSpacing: "0.06em" }}>
            STORAGE VAULT V2
          </div>
          <div style={{ marginTop: 2, fontFamily: FONTS.display, fontSize: 17.5, fontWeight: 800, textAlign: "center" }}>
            GNOT ↔ stGNOT
          </div>
          <div
            style={{
              marginTop: 6,
              padding: "3px 10px",
              borderRadius: 999,
              background: "rgba(255, 255, 255, 0.18)",
              fontFamily: FONTS.mono,
              fontSize: 10,
              fontWeight: 700,
              transform: `rotate(${(Math.sin(rotDeg * 0.04) * 0.6).toFixed(2)}deg)`,
            }}
          >
            Pooled Paymaster
          </div>
        </div>

        {/* Four Surrounding Architectural Cards */}
        {nodes.map((n, idx) => (
          <div
            key={n.title}
            style={{
              position: "absolute",
              left: `${(n.left / 820) * 100}%`,
              top: `${(n.top / 390) * 100}%`,
              width: "24.8%",
              padding: "11px 13px",
              borderRadius: 16,
              background: "rgba(255, 255, 255, 0.96)",
              border: `1.5px solid ${n.accent}`,
              boxShadow: CARD_SHADOW,
              opacity: interpolate(pNodes, [0, 1], [0, 1]),
              transform: `translate3d(0, ${interpolate(pNodes, [0, 1], [idx < 2 ? -12 : 12, 0]).toFixed(1)}px, 0)`,
              zIndex: 4,
            }}
          >
            <div style={{ fontFamily: FONTS.display, fontSize: 14.5, fontWeight: 800, color: COLORS.inkPrimary }}>
              {n.title}
            </div>
            <div
              style={{
                display: "inline-block",
                marginTop: 4,
                padding: "2px 8px",
                borderRadius: 999,
                background: n.bg,
                fontFamily: FONTS.mono,
                fontSize: 10,
                fontWeight: 700,
                color: n.accent,
              }}
            >
              {n.pill}
            </div>
            <div style={{ marginTop: 5, fontFamily: FONTS.sans, fontSize: 11.5, fontWeight: 600, color: COLORS.inkMuted }}>
              {n.sub}
            </div>
          </div>
        ))}
      </div>
    </StageFrame>
  );
};

/**
 * 2. Liquid Storage Vault & dApp Grants Motion Stage (Scene 3)
 */
export const StorageVaultStage: React.FC<{ height?: number }> = ({ height = 505 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const fillPct = interpolate(frame, [10, 190], [62, 84], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const navVal = interpolate(frame, [15, 210], [1.0, 1.0842], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const drawProg = interpolate(frame, [18, 175], [0, 1], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Animated liquid wave path in SVG 240x160 tank
  const waterY = 160 - (fillPct / 100) * 140;
  const phase = frame * 0.14;
  let waveD = `M 0 ${waterY.toFixed(1)}`;
  for (let x = 0; x <= 240; x += 12) {
    const wy = waterY + Math.sin(x * 0.055 + phase) * 5.5;
    waveD += ` L ${x} ${wy.toFixed(1)}`;
  }
  waveD += " L 240 165 L 0 165 Z";

  const grantDapps = [
    { name: "On-Chain Games", used: 78, fee: "142 aUSD/wk", color: COLORS.brand },
    { name: "Social Realms", used: 64, fee: "96 aUSD/wk", color: COLORS.azure },
    { name: "Orderbook DEX", used: 88, fee: "215 GNOT/wk", color: COLORS.emerald },
  ];

  const dropProgress = (frame % 36) / 36;
  const dropY = 8 + dropProgress * 42;
  const dropOp = interpolate(dropProgress, [0, 0.2, 0.85, 1], [0, 1, 1, 0]);

  const sparkPts: [number, number][] = [
    [16, 68],
    [110, 62],
    [220, 52],
    [340, 44],
    [470, 32],
    [600, 22],
    [740, 12],
  ];
  const activeIdx = Math.min(sparkPts.length - 1, Math.floor(drawProg * (sparkPts.length - 1)));
  const lastPt = sparkPts[activeIdx];

  return (
    <StageFrame
      badge="HIGHLIGHT 01 · STORAGE VAULT V2 & GRANTS"
      caption="storage_vault_v2 (stGNOT) · storage_grants_v2 · storage_registry"
      height={height}
      statusTag="LIQUID PAYMASTER"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
        {/* Top Row: Liquid Tank + dApp Credit Lines */}
        <div style={{ display: "grid", gridTemplateColumns: "0.95fr 1.05fr", gap: 14, flex: 1 }}>
          {/* Liquid Storage Tank */}
          <div
            style={{
              padding: "12px 14px",
              borderRadius: 18,
              background: COLORS.bgCard,
              border: `1.5px solid ${COLORS.borderBrand}`,
              boxShadow: CARD_SHADOW,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.brand }}>
                LIQUID VAULT TANK
              </span>
              <span style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 800, color: COLORS.emerald }}>
                +{fillPct.toFixed(0)}% BACKED
              </span>
            </div>

            <div style={{ position: "relative", height: 158, borderRadius: 14, overflow: "hidden", background: COLORS.bgIce, border: `1px solid ${COLORS.borderBrand}`, marginTop: 8 }}>
              <svg width="100%" height="100%" viewBox="0 0 240 160" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="tankLiquid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLORS.sky} />
                    <stop offset="55%" stopColor={COLORS.brandMid} />
                    <stop offset="100%" stopColor={COLORS.brandDeep} />
                  </linearGradient>
                </defs>
                {/* Incoming GNOT droplet */}
                <circle cx="120" cy={dropY} r="6.5" fill={COLORS.brand} opacity={dropOp} />
                <path d={waveD} fill="url(#tankLiquid)" fillOpacity="0.90" />
              </svg>
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                }}
              >
                <div style={{ padding: "4px 12px", borderRadius: 999, background: "rgba(255,255,255,0.92)", fontFamily: FONTS.display, fontSize: 17, fontWeight: 800, color: COLORS.inkPrimary, boxShadow: "0 4px 14px rgba(15,23,42,0.12)" }}>
                  GNOT → stGNOT
                </div>
                <div style={{ marginTop: 6, fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: "#ffffff", textShadow: "0 1px 4px rgba(15,23,42,0.45)" }}>
                  GRC-20 Yield Receipt
                </div>
              </div>
            </div>
          </div>

          {/* Sponsored dApp Credit Lines */}
          <div
            style={{
              padding: "12px 14px",
              borderRadius: 18,
              background: COLORS.bgCard,
              border: `1.5px solid ${COLORS.borderBrand}`,
              boxShadow: CARD_SHADOW,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 700, color: COLORS.azure }}>
                DAPP CREDIT LINES
              </span>
              <span style={{ padding: "2px 8px", borderRadius: 999, background: COLORS.emeraldSoft, fontFamily: FONTS.mono, fontSize: 10, fontWeight: 700, color: COLORS.emerald }}>
                0 LOCKUP
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
              {grantDapps.map((d, idx) => {
                const sp = spring({ frame: Math.max(0, frame - (22 + idx * 14)), fps, config: SNAPPY_SPRING });
                const barW = d.used * interpolate(sp, [0, 1], [0.2, 1]);
                return (
                  <div key={d.name} style={{ padding: "8px 10px", borderRadius: 12, background: COLORS.bgSoft, border: `1px solid ${COLORS.border}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontFamily: FONTS.display, fontSize: 13, fontWeight: 700, color: COLORS.inkPrimary }}>
                        {d.name}
                      </span>
                      <span style={{ fontFamily: FONTS.mono, fontSize: 10.5, fontWeight: 700, color: COLORS.emerald }}>
                        +{d.fee}
                      </span>
                    </div>
                    <div style={{ marginTop: 6, height: 7, borderRadius: 999, background: "rgba(8, 71, 247, 0.10)", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${barW.toFixed(1)}%`, borderRadius: 999, background: d.color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Panel: Live stGNOT NAV Exchange Rate Appreciation */}
        <div
          style={{
            height: 122,
            padding: "11px 16px",
            borderRadius: 18,
            background: COLORS.bgCard,
            border: `1.5px solid ${COLORS.borderBrand}`,
            boxShadow: CARD_SHADOW,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <TokenBadge symbol="STGNOT" size={24} />
              <span style={{ fontFamily: FONTS.display, fontSize: 14, fontWeight: 700, color: COLORS.inkPrimary }}>
                stGNOT NAV Appreciation (Fees + Reclaimed GNOT)
              </span>
            </div>
            <span style={{ fontFamily: FONTS.mono, fontSize: 13.5, fontWeight: 800, color: COLORS.emerald, fontVariantNumeric: "tabular-nums" }}>
              1 stGNOT = {navVal.toFixed(4)} GNOT
            </span>
          </div>

          <svg width="100%" height="72" viewBox="0 0 760 76" preserveAspectRatio="none">
            <defs>
              <linearGradient id="navFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(5, 150, 105, 0.25)" />
                <stop offset="100%" stopColor="rgba(5, 150, 105, 0.0)" />
              </linearGradient>
            </defs>
            <path d="M 16 68 L 110 62 L 220 52 L 340 44 L 470 32 L 600 22 L 740 12 L 740 74 L 16 74 Z" fill="url(#navFill)" />
            <path
              d="M 16 68 L 110 62 L 220 52 L 340 44 L 470 32 L 600 22 L 740 12"
              fill="none"
              stroke={COLORS.emerald}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray="780"
              strokeDashoffset={(780 * (1 - drawProg)).toFixed(1)}
            />
            <circle cx={lastPt[0]} cy={lastPt[1]} r="9" fill="rgba(5, 150, 105, 0.22)" />
            <circle cx={lastPt[0]} cy={lastPt[1]} r="4.5" fill={COLORS.emerald} stroke="#ffffff" strokeWidth="2" />
          </svg>
        </div>
      </div>
    </StageFrame>
  );
};

/**
 * 3. Expiring State Grid & Dutch-Auction Sweeper Laser Stage (Scene 4)
 */
export const TtlSweeperStage: React.FC<{ height?: number }> = ({ height = 505 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Smooth sweeper laser glide across the 4 columns
  const sweepProg = interpolate(frame, [45, Math.round(durationInFrames * 0.72)], [0, 1], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const sweepX = sweepProg * 100;

  const tiles = [
    { id: "ORD-409", col: 0, exp: true },
    { id: "GAME-82", col: 1, exp: false },
    { id: "POST-19", col: 2, exp: true },
    { id: "BID-312", col: 3, exp: true },
    { id: "SESS-07", col: 0, exp: true },
    { id: "ORDER-5", col: 1, exp: true },
    { id: "FEED-64", col: 2, exp: false },
    { id: "LOCK-91", col: 3, exp: true },
    { id: "GAME-89", col: 0, exp: false },
    { id: "ORD-514", col: 1, exp: true },
    { id: "CHAT-28", col: 2, exp: true },
    { id: "VOTE-11", col: 3, exp: true },
  ];

  // Dutch Auction curve marker slides up until ~68% then executes sweep
  const auctionProg = interpolate(frame, [28, Math.round(durationInFrames * 0.76)], [0.05, 0.78], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const sweptDone = sweepProg > 0.72;
  const dotX = 24 + auctionProg * 680;
  const dotY = 74 - Math.pow(auctionProg, 1.35) * 56;

  return (
    <StageFrame
      badge="HIGHLIGHT 02 · TTL EXPIRING STATE & SWEEPER"
      caption="ttl_v2 Pure Library + bounty_dutch_v2 Permissionless Pruning"
      height={height}
      statusTag={sweptDone ? "GNOT UNLOCKED" : "SCANNING TTL"}
      statusColor={sweptDone ? COLORS.emerald : COLORS.brand}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
        {/* Top 4x3 State Grid with Emerald Sweeper Beam */}
        <div
          style={{
            position: "relative",
            flex: 1,
            padding: "12px 14px",
            borderRadius: 18,
            background: COLORS.bgCard,
            border: `1.5px solid ${COLORS.borderBrand}`,
            boxShadow: CARD_SHADOW,
            overflow: "hidden",
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 10,
            alignContent: "center",
          }}
        >
          {tiles.map((t) => {
            const colThreshold = (t.col + 0.55) * 25;
            const isSwept = t.exp && sweepX >= colThreshold;
            const isExpiredWaiting = t.exp && !isSwept;
            const bg = isSwept ? COLORS.emeraldSoft : isExpiredWaiting ? COLORS.amberSoft : COLORS.bgIce;
            const bd = isSwept ? COLORS.emerald : isExpiredWaiting ? COLORS.amber : COLORS.borderBrand;
            const tc = isSwept ? COLORS.emerald : isExpiredWaiting ? COLORS.amber : COLORS.brand;

            return (
              <div
                key={t.id}
                style={{
                  padding: "10px 10px",
                  borderRadius: 12,
                  background: bg,
                  border: `1.2px solid ${bd}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  minHeight: 54,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontFamily: FONTS.mono, fontSize: 10.5, fontWeight: 800, color: COLORS.inkPrimary }}>
                    {t.id}
                  </span>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: tc }} />
                </div>
                <div style={{ marginTop: 4, fontFamily: FONTS.mono, fontSize: 9.5, fontWeight: 700, color: tc }}>
                  {isSwept ? "✓ SWEPT +GNOT" : isExpiredWaiting ? "TTL EXPIRED" : "ACTIVE STATE"}
                </div>
              </div>
            );
          })}

          {/* Animated Vertical Sweeper Laser Beam */}
          {sweepProg > 0.01 && sweepProg < 0.99 && (
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${sweepX.toFixed(1)}%`,
                width: 4,
                background: COLORS.emeraldLight,
                boxShadow: "0 0 22px 6px rgba(16, 185, 129, 0.55)",
                pointerEvents: "none",
              }}
            />
          )}
        </div>

        {/* Bottom Panel: Dutch-Auction Bounty Escalation Curve */}
        <div
          style={{
            height: 128,
            padding: "11px 16px",
            borderRadius: 18,
            background: COLORS.bgCard,
            border: `1.5px solid ${sweptDone ? COLORS.emerald : COLORS.borderBrand}`,
            boxShadow: CARD_SHADOW,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: FONTS.display, fontSize: 14, fontWeight: 700, color: COLORS.inkPrimary }}>
              Dutch-Auction Sweeper Bounty · bounty_dutch_v2
            </span>
            <span
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                background: sweptDone ? COLORS.emeraldSoft : COLORS.bgIce,
                fontFamily: FONTS.mono,
                fontSize: 11,
                fontWeight: 800,
                color: sweptDone ? COLORS.emerald : COLORS.brand,
              }}
            >
              {sweptDone ? "✓ SWEEP EXECUTED · BOUNTY CLAIMED" : "BOUNTY ESCALATING"}
            </span>
          </div>

          <svg width="100%" height="76" viewBox="0 0 740 82" preserveAspectRatio="none">
            <defs>
              <linearGradient id="dutchFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(8, 71, 247, 0.22)" />
                <stop offset="100%" stopColor="rgba(8, 71, 247, 0.0)" />
              </linearGradient>
            </defs>
            <path d="M 24 74 Q 400 70 704 16 L 704 78 L 24 78 Z" fill="url(#dutchFill)" />
            <path d="M 24 74 Q 400 70 704 16" fill="none" stroke={COLORS.brand} strokeWidth="3.2" strokeLinecap="round" />
            <line x1={dotX} y1="14" x2={dotX} y2="76" stroke={COLORS.emerald} strokeDasharray="4 4" strokeWidth="1.5" />
            <circle cx={dotX} cy={dotY} r="10" fill={sweptDone ? "rgba(5, 150, 105, 0.24)" : "rgba(8, 71, 247, 0.22)"} />
            <circle cx={dotX} cy={dotY} r="5" fill={sweptDone ? COLORS.emerald : COLORS.brand} stroke="#ffffff" strokeWidth="2" />
          </svg>
        </div>
      </div>
    </StageFrame>
  );
};

/**
 * 4. 3-Layer Modular Stack + Self-Repaying stGNOT Meter (Scene 5)
 */
export const LendingVaultStage: React.FC<{ height?: number }> = ({ height = 505 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const collUsd = interpolate(frame, [40, 210], [1240.0, 1318.4], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const debtUsd = 680.0;
  const ltvPct = (debtUsd / collUsd) * 100;
  const hfVal = (collUsd * 0.78) / debtUsd;

  const layers = [
    {
      num: "L3",
      title: "Prime Curated Vault (vault_v2)",
      sub: "One-click passive aUSD yield · 24h asymmetric timelock",
      accent: COLORS.azure,
      bg: COLORS.skySoft,
      delay: 14,
    },
    {
      num: "L2",
      title: "Adapters & Adaptive IRM (adp_stgnot_v2)",
      sub: "90% target curve · Isolated stGNOT, GNOT & aLLP risk gates",
      accent: COLORS.brandMid,
      bg: COLORS.bgIce,
      delay: 26,
    },
    {
      num: "L1",
      title: "Immutable Isolated Core (core_v1)",
      sub: "Zero shared-pool contagion · Independent LTV per pair",
      accent: COLORS.brandDeep,
      bg: COLORS.brandSoft,
      delay: 38,
    },
  ];

  const streamPos = (frame % 42) / 42;

  return (
    <StageFrame
      badge="HIGHLIGHT 03 · STGNOT CREDIT & ISOLATED CORE"
      caption="core_v1 · vault_v2 · adp_stgnot_v2 Self-Repaying Collateral"
      height={height}
      statusTag="3-LAYER MODULAR"
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 12, flex: 1 }}>
        {/* 3-Layer Floating Stack */}
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 9, flex: 1, justifyContent: "center" }}>
          {/* Vertical Rising Luminous Beam behind layers */}
          <div
            style={{
              position: "absolute",
              left: 34,
              top: 18,
              bottom: 18,
              width: 3,
              borderRadius: 999,
              background: "rgba(8, 71, 247, 0.16)",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: -3.5,
                bottom: `${(streamPos * 90).toFixed(1)}%`,
                width: 10,
                height: 18,
                borderRadius: 999,
                background: COLORS.brand,
                boxShadow: `0 0 12px ${COLORS.brandLight}`,
              }}
            />
          </div>

          {layers.map((ly) => {
            const sp = spring({ frame: Math.max(0, frame - ly.delay), fps, config: HERO_SPRING });
            return (
              <div
                key={ly.num}
                style={{
                  position: "relative",
                  marginLeft: 18,
                  padding: "11px 16px",
                  borderRadius: 16,
                  background: "rgba(255, 255, 255, 0.96)",
                  border: `1.5px solid ${ly.accent}`,
                  boxShadow: CARD_SHADOW,
                  opacity: interpolate(sp, [0, 0.35, 1], [0, 1, 1]),
                  transform: `translate3d(0, ${interpolate(sp, [0, 1], [16, 0]).toFixed(1)}px, 0)`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ fontFamily: FONTS.display, fontSize: 15, fontWeight: 800, color: COLORS.inkPrimary }}>
                    {ly.title}
                  </div>
                  <div style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 12, color: COLORS.inkMuted }}>
                    {ly.sub}
                  </div>
                </div>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 999,
                    background: ly.bg,
                    fontFamily: FONTS.mono,
                    fontSize: 11,
                    fontWeight: 800,
                    color: ly.accent,
                  }}
                >
                  {ly.num}
                </span>
              </div>
            );
          })}
        </div>

        {/* Bottom Panel: Self-Repaying stGNOT Collateral Strengthening Meter */}
        <div
          style={{
            height: 126,
            padding: "12px 16px",
            borderRadius: 18,
            background: "linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)",
            border: `1.5px solid ${COLORS.brand}`,
            boxShadow: CARD_SHADOW,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <TokenBadge symbol="STGNOT" size={24} />
              <span style={{ fontFamily: FONTS.mono, fontSize: 11.5, fontWeight: 800, color: COLORS.brand }}>
                SELF-REPAYING STGNOT POSITION
              </span>
            </div>
            <span style={{ fontFamily: FONTS.mono, fontSize: 12, fontWeight: 800, color: COLORS.emerald }}>
              HF {hfVal.toFixed(2)} (IMPROVING)
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 10, color: COLORS.inkMuted, fontWeight: 700 }}>
                COLLATERAL VALUE
              </div>
              <div style={{ fontFamily: FONTS.display, fontSize: 20, fontWeight: 800, color: COLORS.emerald, fontVariantNumeric: "tabular-nums" }}>
                ${collUsd.toFixed(2)}
              </div>
            </div>
            <div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 10, color: COLORS.inkMuted, fontWeight: 700 }}>
                BORROWED AUSD
              </div>
              <div style={{ fontFamily: FONTS.display, fontSize: 20, fontWeight: 800, color: COLORS.inkPrimary, fontVariantNumeric: "tabular-nums" }}>
                ${debtUsd.toFixed(2)}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontFamily: FONTS.mono, fontSize: 10, color: COLORS.inkMuted, fontWeight: 700 }}>
                EFFECTIVE LTV
              </div>
              <div style={{ fontFamily: FONTS.display, fontSize: 20, fontWeight: 800, color: COLORS.brand, fontVariantNumeric: "tabular-nums" }}>
                {ltvPct.toFixed(1)}%
              </div>
            </div>
          </div>

          <div style={{ height: 8, borderRadius: 999, background: "rgba(8, 71, 247, 0.12)", overflow: "hidden" }}>
            <div
              style={{
                height: "100%",
                width: `${ltvPct.toFixed(1)}%`,
                borderRadius: 999,
                background: `linear-gradient(90deg, ${COLORS.emerald}, ${COLORS.brand})`,
              }}
            />
          </div>
        </div>
      </div>
    </StageFrame>
  );
};

/**
 * 5. Dual-Phase 1-Click Router & PoR Shield Motion Stage (Scene 6)
 */
export const RouterPorStage: React.FC<{ height?: number }> = ({ height = 505 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const splitFrame = Math.round(durationInFrames * 0.48);
  const rewindStart = Math.round(splitFrame * 0.56);
  const isPorPhase = frame >= splitFrame;
  const isReversing = !isPorPhase && frame >= rewindStart;

  const tripStart = splitFrame + Math.round((durationInFrames - splitFrame) * 0.25);
  const restoreStart = splitFrame + Math.round((durationInFrames - splitFrame) * 0.68);
  const isPaused = isPorPhase && frame >= tripStart && frame < restoreStart;
  const isRestored = isPorPhase && frame >= restoreStart;

  const leverage = !isReversing
    ? interpolate(frame, [16, rewindStart - 10], [1.0, 3.0], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : interpolate(frame, [rewindStart, splitFrame - 14], [3.0, 1.0], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  const orbitAngle = isReversing ? -(frame * 4.2) : frame * 3.4;

  return (
    <StageFrame
      badge={isPorPhase ? "HIGHLIGHT 04 · POR V2 CIRCUIT BREAKER" : "HIGHLIGHT 04 · 1-CLICK ATOMIC ROUTER"}
      caption={isPorPhase ? "por_v2 Quorum Guard + 24/7 Keeper & Solvency Prover" : "router_v3 + swap_desk_v2 · Forward Loop ↔ Reverse Unwind"}
      height={height}
      statusTag={isPaused ? "BRIDGE ISOLATED" : isPorPhase ? "POR VERIFIED" : `${leverage.toFixed(2)}x LOOP`}
      statusColor={isPaused ? COLORS.amber : isPorPhase ? COLORS.emerald : COLORS.brand}
    >
      {!isPorPhase ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, justifyContent: "space-between" }}>
          {/* Orbital Ring Visualizer */}
          <div style={{ position: "relative", flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="290" height="230" viewBox="0 0 290 230">
              <circle cx="145" cy="115" r="88" fill="none" stroke="rgba(8, 71, 247, 0.14)" strokeWidth="14" />
              <circle
                cx="145"
                cy="115"
                r="88"
                fill="none"
                stroke={isReversing ? COLORS.azure : COLORS.brand}
                strokeWidth="4.5"
                strokeDasharray="110 38"
                transform={`rotate(${orbitAngle.toFixed(1)} 145 115)`}
                strokeLinecap="round"
              />
              <circle
                cx="145"
                cy="115"
                r="62"
                fill="none"
                stroke={COLORS.sky}
                strokeWidth="2"
                strokeDasharray="8 6"
                transform={`rotate(${(-orbitAngle * 0.7).toFixed(1)} 145 115)`}
              />
              <circle
                cx={(145 + 88 * Math.cos((orbitAngle * Math.PI) / 180)).toFixed(1)}
                cy={(115 + 88 * Math.sin((orbitAngle * Math.PI) / 180)).toFixed(1)}
                r="7"
                fill={isReversing ? COLORS.azure : COLORS.brand}
                stroke="#ffffff"
                strokeWidth="2.5"
              />
            </svg>
            <div style={{ position: "absolute", textAlign: "center" }}>
              <div style={{ fontFamily: FONTS.mono, fontSize: 10.5, fontWeight: 700, color: isReversing ? COLORS.azure : COLORS.brand }}>
                {isReversing ? "◀◀ REVERSE UNWIND" : "▶▶ FLASH-LOOP"}
              </div>
              <div style={{ fontFamily: FONTS.display, fontSize: 38, fontWeight: 800, color: COLORS.inkPrimary, fontVariantNumeric: "tabular-nums" }}>
                {leverage.toFixed(2)}x
              </div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 10, fontWeight: 700, color: COLORS.inkMuted }}>
                0.05% FLASH LOAN
              </div>
            </div>
          </div>

          {/* 4 Atomic Steps Strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
            {["1. Deposit", "2. Flash aUSD", "3. Swap Desk", "4. 1-Tx Lock"].map((lbl) => (
              <div
                key={lbl}
                style={{
                  padding: "9px 8px",
                  borderRadius: 12,
                  background: COLORS.bgCard,
                  border: `1px solid ${isReversing ? COLORS.azure : COLORS.borderBrand}`,
                  textAlign: "center",
                  fontFamily: FONTS.mono,
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: COLORS.inkPrimary,
                }}
              >
                {lbl}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, justifyContent: "space-between" }}>
          {/* Hexagonal PoR Shield Centerpiece */}
          <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "10px 14px", borderRadius: 18, background: COLORS.bgCard, border: `1.5px solid ${isPaused ? COLORS.amber : COLORS.emerald}`, boxShadow: CARD_SHADOW }}>
            <svg width="88" height="88" viewBox="0 0 100 100" style={{ flexShrink: 0 }}>
              <polygon
                points="50,6 90,28 90,72 50,94 10,72 10,28"
                fill={isPaused ? COLORS.amberSoft : COLORS.emeraldSoft}
                stroke={isPaused ? COLORS.amber : COLORS.emerald}
                strokeWidth="4"
              />
              <text x="50" y="55" textAnchor="middle" fontFamily={FONTS.mono} fontSize="18" fontWeight="800" fill={isPaused ? COLORS.amber : COLORS.emerald}>
                {isPaused ? "PAUSE" : "3/4"}
              </text>
            </svg>
            <div>
              <div style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 800, color: isPaused ? COLORS.amber : COLORS.emerald }}>
                {isPaused ? "BRIDGE ANOMALY ISOLATED IN 1 BLOCK" : isRestored ? "✓ QUORUM RESTORED HEALTHY" : "✓ ED25519 RESERVE QUORUM VERIFIED"}
              </div>
              <div style={{ marginTop: 4, fontFamily: FONTS.display, fontSize: 19, fontWeight: 800, color: COLORS.inkPrimary }}>
                por_v2 Circuit Breaker Shield
              </div>
              <div style={{ marginTop: 2, fontFamily: FONTS.sans, fontSize: 12.5, color: COLORS.inkMuted }}>
                Halts stressed bridged borrows automatically — never freezes native markets or repayments.
              </div>
            </div>
          </div>

          {/* 3 Live Flow Lanes */}
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {[
              { name: "Bridged Borrow Gate", state: isPaused ? "PAUSED (1 BLK)" : "100.8% BACKED", ok: !isPaused },
              { name: "Repayments & Liquidations", state: "ALWAYS OPEN (100%)", ok: true },
              { name: "stGNOT & Native GNOT", state: "UNAFFECTED (100%)", ok: true },
            ].map((lane) => (
              <div
                key={lane.name}
                style={{
                  padding: "10px 14px",
                  borderRadius: 13,
                  background: lane.ok ? COLORS.emeraldSoft : COLORS.roseSoft,
                  border: `1.2px solid ${lane.ok ? COLORS.emerald : COLORS.rose}`,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontFamily: FONTS.display, fontSize: 13.5, fontWeight: 700, color: COLORS.inkPrimary }}>
                  {lane.name}
                </span>
                <span style={{ fontFamily: FONTS.mono, fontSize: 11, fontWeight: 800, color: lane.ok ? COLORS.emerald : COLORS.rose }}>
                  {lane.state}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </StageFrame>
  );
};
