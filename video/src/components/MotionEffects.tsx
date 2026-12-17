import React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CARD_SHADOW, CINEMA_EASE, COLORS, FONTS, HERO_SHADOW, HERO_SPRING, SNAPPY_SPRING } from "../design";

interface SceneEnvelopeProps {
  transitionFrames: number;
  isFirst?: boolean;
  isLast?: boolean;
  children: React.ReactNode;
}

export const SceneEnvelope: React.FC<SceneEnvelopeProps> = ({
  transitionFrames,
  isFirst = false,
  isLast = false,
  children,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const enterOpacity = isFirst
    ? interpolate(frame, [0, 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : interpolate(frame, [0, transitionFrames], [0, 1], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  const enterScale = isFirst
    ? 1
    : interpolate(frame, [0, transitionFrames + 8], [1.028, 1], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  const exitStart = Math.max(transitionFrames, durationInFrames - (isLast ? 18 : transitionFrames));
  const exitOpacity = interpolate(frame, [exitStart, durationInFrames], [1, 0], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const exitScale = interpolate(frame, [exitStart, durationInFrames], [1, isLast ? 0.985 : 0.988], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cutPulse = isFirst
    ? 0
    : interpolate(frame, [0, 5, transitionFrames + 4], [0, 0.22, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });

  return (
    <AbsoluteFill
      style={{
        opacity: Math.min(enterOpacity, exitOpacity),
        transform: `scale(${(enterScale * exitScale).toFixed(4)})`,
        transformOrigin: "50% 50%",
      }}
    >
      {children}
      {cutPulse > 0.002 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 68% 58% at 50% 50%, rgba(255, 255, 255, 0.85), rgba(59, 130, 246, 0.16) 55%, transparent 78%)",
            opacity: cutPulse,
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};

interface RevealLineProps {
  delay?: number;
  distance?: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export const RevealLine: React.FC<RevealLineProps> = ({
  delay = 0,
  distance = 40,
  children,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: HERO_SPRING,
  });
  const y = interpolate(p, [0, 1], [distance, 0]);
  const op = interpolate(p, [0, 0.35, 1], [0, 1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div style={{ overflow: "hidden", ...style }}>
      <div style={{ transform: `translate3d(0, ${y.toFixed(2)}px, 0)`, opacity: op }}>{children}</div>
    </div>
  );
};

interface LightSheenProps {
  startFrame: number;
  duration?: number;
  borderRadius?: number;
  color?: string;
}

export const LightSheen: React.FC<LightSheenProps> = ({
  startFrame,
  duration = 28,
  borderRadius = 16,
  color = "rgba(37, 99, 235, 0.18)",
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [startFrame, startFrame + duration], [-0.35, 1.35], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  if (frame < startFrame || frame > startFrame + duration) return null;

  const leftPct = (progress * 100).toFixed(2);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        borderRadius,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: "-25%",
          bottom: "-25%",
          left: `${leftPct}%`,
          width: "34%",
          transform: "skewX(-22deg)",
          background: `linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.55) 45%, ${color} 60%, transparent 100%)`,
        }}
      />
    </div>
  );
};

interface AstroLendEmblemProps {
  size?: number;
  reverseAssembled?: boolean;
  lockFrame?: number;
}

/**
 * Reverse-assembled geometric sapphire shield cradling the official AstroLend brand mark.
 * Outer arcs & shards converge in reverse to lock around astrolend-logo.png at lockFrame.
 */
export const AstroLendEmblem: React.FC<AstroLendEmblemProps> = ({
  size = 164,
  reverseAssembled = true,
  lockFrame = 26,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const lockSpring = spring({
    frame: Math.max(0, frame - 2),
    fps,
    config: { damping: 18, stiffness: 95, mass: 0.9 },
  });
  const scatter = reverseAssembled ? Math.max(0, 1 - lockSpring) : 0;

  const drawProg = reverseAssembled
    ? interpolate(frame, [6, lockFrame], [0, 1], {
        easing: CINEMA_EASE,
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  const shockProg = interpolate(frame, [lockFrame, lockFrame + 28], [0, 1], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const shockOp = interpolate(frame, [lockFrame, lockFrame + 6, lockFrame + 28], [0, 0.75, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const pulse = 1 + Math.sin(frame * 0.07) * 0.035;
  const ringPerimeter = 2 * Math.PI * 66;

  const shardArcs = [
    { d: "M 74 8 A 66 66 0 0 1 140 74", dx: -26, dy: -26, rot: -42 },
    { d: "M 140 74 A 66 66 0 0 1 74 140", dx: 26, dy: -26, rot: 42 },
    { d: "M 74 140 A 66 66 0 0 1 8 74", dx: 26, dy: 26, rot: -42 },
    { d: "M 8 74 A 66 66 0 0 1 74 8", dx: -26, dy: 26, rot: 42 },
  ];

  const logoScale = 1 - scatter * 0.28;
  const logoRot = scatter * -14;

  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        display: "grid",
        placeItems: "center",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: -size * 0.35,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(8, 71, 247, 0.24) 0%, rgba(56, 189, 248, 0.14) 44%, transparent 72%)",
          transform: `scale(${(0.75 + 0.35 * (1 - scatter)) * pulse})`,
          filter: "blur(16px)",
        }}
      />

      {shockOp > 0.005 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            border: `2.5px solid ${COLORS.brand}`,
            opacity: shockOp,
            transform: `scale(${0.86 + shockProg * 1.45})`,
          }}
        />
      )}

      <svg
        width={size}
        height={size}
        viewBox="-14 -14 176 176"
        fill="none"
        style={{ position: "absolute", inset: 0, overflow: "visible" }}
      >
        {shardArcs.map((sh, idx) => (
          <path
            key={idx}
            d={sh.d}
            stroke={idx % 2 === 0 ? COLORS.brand : COLORS.azure}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeOpacity={0.92 - scatter * 0.45}
            transform={`translate(${(sh.dx * scatter).toFixed(2)}, ${(sh.dy * scatter).toFixed(2)}) rotate(${(sh.rot * scatter).toFixed(2)} 74 74)`}
          />
        ))}
        <circle
          cx="74"
          cy="74"
          r="66"
          stroke={COLORS.brandMid}
          strokeOpacity={0.28 * (1 - scatter)}
          strokeWidth="1.5"
          strokeDasharray={ringPerimeter}
          strokeDashoffset={ringPerimeter * (1 - drawProg)}
        />
      </svg>

      <div
        style={{
          position: "relative",
          width: size * 0.78,
          height: size * 0.78,
          borderRadius: "50%",
          background: "linear-gradient(145deg, #ffffff 0%, #eff6ff 100%)",
          border: `2px solid ${COLORS.borderBrandStrong}`,
          boxShadow: "0 20px 55px rgba(8, 71, 247, 0.22), inset 0 2px 6px rgba(255,255,255,0.9)",
          display: "grid",
          placeItems: "center",
          overflow: "hidden",
          transform: `scale(${logoScale.toFixed(4)}) rotate(${logoRot.toFixed(2)}deg)`,
        }}
      >
        <Img
          src={staticFile("assets/astrolend-logo.png")}
          style={{
            width: "82%",
            height: "82%",
            borderRadius: "50%",
            objectFit: "cover",
          }}
        />
        <LightSheen startFrame={lockFrame - 2} duration={28} borderRadius={999} />
      </div>
    </div>
  );
};

interface ArtworkFrameProps {
  src: string;
  badge: string;
  caption?: string;
  delay?: number;
  width?: number | string;
  height?: number;
  kenBurnsScale?: [number, number];
  kenBurnsPanX?: [number, number];
  children?: React.ReactNode;
}

export const ArtworkFrame: React.FC<ArtworkFrameProps> = ({
  src,
  badge,
  caption,
  delay = 4,
  width = "100%",
  height = 500,
  kenBurnsScale = [1.02, 1.09],
  kenBurnsPanX = [-10, 10],
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const enterP = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: HERO_SPRING,
  });
  const op = interpolate(enterP, [0, 0.35, 1], [0, 1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const yEnter = interpolate(enterP, [0, 1], [36, 0]);
  const floatY = Math.sin(frame * 0.028) * 5;
  const tiltY = Math.sin(frame * 0.018) * 1.4;

  const kbScale = interpolate(frame, [0, durationInFrames], kenBurnsScale, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const kbPan = interpolate(frame, [0, durationInFrames], kenBurnsPanX, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "relative",
        width,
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
          background: COLORS.bgIce,
          border: `1px solid ${COLORS.border}`,
        }}
      >
        <Img
          src={staticFile(src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${kbScale.toFixed(4)}) translate3d(${kbPan.toFixed(2)}px, 0, 0)`,
          }}
        />
        <LightSheen startFrame={delay + 18} duration={32} borderRadius={20} />

        {/* Top-left crisp blue editorial badge */}
        <div
          style={{
            position: "absolute",
            top: 14,
            left: 14,
            padding: "6px 14px",
            borderRadius: 999,
            background: "rgba(255, 255, 255, 0.94)",
            border: `1px solid ${COLORS.borderBrand}`,
            boxShadow: CARD_SHADOW,
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontFamily: FONTS.mono,
            fontSize: 12,
            fontWeight: 700,
            color: COLORS.brand,
            letterSpacing: "0.04em",
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: COLORS.brand,
              boxShadow: `0 0 8px ${COLORS.brandLight}`,
            }}
          />
          {badge}
        </div>

        {children}
      </div>

      {caption && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "2px 8px 4px",
            fontFamily: FONTS.sans,
            fontSize: 13.5,
            fontWeight: 600,
            color: COLORS.inkSecondary,
          }}
        >
          <span>{caption}</span>
          <span style={{ fontFamily: FONTS.mono, fontSize: 12, color: COLORS.brandMid }}>
            ONYX-1 VERIFIED
          </span>
        </div>
      )}
    </div>
  );
};

interface TargetBeaconProps {
  xPct: number;
  yPct: number;
  num?: string | number;
  label: string;
  delay?: number;
  align?: "left" | "right";
  accent?: string;
}

export const TargetBeacon: React.FC<TargetBeaconProps> = ({
  xPct,
  yPct,
  num,
  label,
  delay = 0,
  align,
  accent = COLORS.brand,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const p = spring({
    frame: Math.max(0, frame - delay),
    fps,
    config: SNAPPY_SPRING,
  });
  const op = interpolate(p, [0, 0.3, 1], [0, 1, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  if (frame < delay) return null;

  const sideAlign: "left" | "right" = align ?? (xPct > 55 ? "left" : "right");
  const pulse = ((frame - delay) % 38) / 38;
  const pulseScale = 1 + pulse * 1.35;
  const pulseOp = (1 - pulse) * 0.55;

  return (
    <div
      style={{
        position: "absolute",
        left: `${xPct}%`,
        top: `${yPct}%`,
        opacity: op,
        zIndex: 8,
        pointerEvents: "none",
        transform: `translate(-50%, -50%) scale(${(0.85 + 0.15 * p).toFixed(4)})`,
        transformOrigin: "50% 50%",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 26,
          height: 26,
          borderRadius: "50%",
          border: `2px solid ${accent}`,
          opacity: pulseOp,
          transform: `translate(-50%, -50%) scale(${pulseScale.toFixed(2)})`,
        }}
      />

      <div
        style={{
          minWidth: 26,
          height: 26,
          padding: "0 7px",
          borderRadius: 999,
          background: accent,
          color: "#ffffff",
          border: "2px solid #ffffff",
          boxShadow: `0 4px 14px rgba(8, 71, 247, 0.35)`,
          display: "grid",
          placeItems: "center",
          fontFamily: FONTS.mono,
          fontSize: 11,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {num ?? "•"}
      </div>

      <div
        style={{
          position: "absolute",
          top: "50%",
          ...(sideAlign === "left" ? { right: 32 } : { left: 32 }),
          transform: "translateY(-50%)",
          padding: "5px 12px",
          borderRadius: 8,
          background: "rgba(255, 255, 255, 0.96)",
          border: `1.5px solid ${accent}`,
          boxShadow: "0 10px 24px rgba(15, 23, 42, 0.12)",
          color: COLORS.inkPrimary,
          fontFamily: FONTS.sans,
          fontSize: 12.5,
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
    </div>
  );
};

interface CountUpProps {
  from?: number;
  to: number;
  startFrame?: number;
  duration?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

export const CountUp: React.FC<CountUpProps> = ({
  from = 0,
  to,
  startFrame = 0,
  duration = 28,
  decimals = 0,
  prefix = "",
  suffix = "",
}) => {
  const frame = useCurrentFrame();
  const val = interpolate(frame, [startFrame, startFrame + duration], [from, to], {
    easing: CINEMA_EASE,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const formatted =
    decimals > 0
      ? val.toFixed(decimals)
      : Math.round(val).toLocaleString("en-US");

  return (
    <span style={{ fontVariantNumeric: "tabular-nums" }}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

const TOKEN_FILES: Record<string, { file: string; bg: string; ring: string }> = {
  AUSD: { file: "assets/ausd.svg", bg: "#eff6ff", ring: "rgba(8, 71, 247, 0.35)" },
  GNOT: { file: "assets/tokens/gnot.svg", bg: "#0f172a", ring: "rgba(8, 71, 247, 0.45)" },
  STGNOT: { file: "assets/tokens/gnot.svg", bg: "#ecfdf5", ring: "rgba(5, 150, 105, 0.50)" },
  WETH: { file: "assets/tokens/eth.svg", bg: "#eef2ff", ring: "rgba(79, 70, 229, 0.35)" },
  USDC: { file: "assets/tokens/usdc.svg", bg: "#ecfdf5", ring: "rgba(5, 150, 105, 0.35)" },
  SALP: { file: "assets/astrolend-logo.svg", bg: "#eff6ff", ring: "rgba(2, 132, 199, 0.40)" },
  ALP: { file: "assets/astrolend-logo.svg", bg: "#eff6ff", ring: "rgba(217, 119, 6, 0.40)" },
  ALLP: { file: "assets/astrolend-logo.svg", bg: "#eff6ff", ring: "rgba(8, 71, 247, 0.50)" },
};

export const TokenBadge: React.FC<{ symbol: string; size?: number }> = ({ symbol, size = 28 }) => {
  const clean = symbol.trim().toUpperCase();
  const meta = TOKEN_FILES[clean] ?? TOKEN_FILES.AUSD;
  const iconDim = Math.round(size * 0.68);
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: meta.bg,
        border: `1.5px solid ${meta.ring}`,
        display: "inline-grid",
        placeItems: "center",
        flexShrink: 0,
      }}
    >
      <Img src={staticFile(meta.file)} style={{ width: iconDim, height: iconDim, objectFit: "contain" }} />
    </span>
  );
};
