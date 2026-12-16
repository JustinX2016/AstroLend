import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { COLORS } from "../design";

interface LuminousBackdropProps {
  act: number;
}

const DUST_NODES = Array.from({ length: 22 }, (_, i) => {
  const seed = (i * 137.508) % 360;
  return {
    id: i,
    xPct: ((i * 31 + 11) % 92) + 4,
    yPct: ((i * 53 + 7) % 86) + 7,
    size: 4 + (i % 4) * 2.5,
    speed: 0.012 + (i % 5) * 0.004,
    phase: seed * 0.04,
    opacity: 0.18 + (i % 4) * 0.08,
  };
});

export const LuminousBackdrop: React.FC<LuminousBackdropProps> = ({ act }) => {
  const frame = useCurrentFrame();

  const orb1X = 16 + Math.sin(frame * 0.008) * 6 + act * 3;
  const orb1Y = 20 + Math.cos(frame * 0.006) * 5;
  const orb2X = 82 + Math.cos(frame * 0.007) * 6 - act * 2;
  const orb2Y = 76 + Math.sin(frame * 0.005) * 5;
  const ringRot = frame * 0.16;
  const ringRotRev = -frame * 0.11;

  const scanY = ((frame * 1.4) % 130) - 15;
  const beamOp = interpolate(Math.sin(frame * 0.025), [-1, 1], [0.22, 0.45]);

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(145deg, ${COLORS.bgCanvas} 0%, #f6f9ff 52%, ${COLORS.bgIce} 100%)`,
        overflow: "hidden",
      }}
    >
      {/* Royal Blue Atmospheric Blooms */}
      <div
        style={{
          position: "absolute",
          left: `${orb1X.toFixed(2)}%`,
          top: `${orb1Y.toFixed(2)}%`,
          width: 1120,
          height: 1120,
          transform: "translate(-50%, -50%)",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(37, 99, 235, 0.14) 0%, rgba(56, 189, 248, 0.07) 42%, transparent 72%)",
          filter: "blur(36px)",
          opacity: beamOp + 0.35,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: `${orb2X.toFixed(2)}%`,
          top: `${orb2Y.toFixed(2)}%`,
          width: 980,
          height: 980,
          transform: "translate(-50%, -50%)",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(8, 71, 247, 0.11) 0%, rgba(59, 130, 246, 0.05) 45%, transparent 74%)",
          filter: "blur(40px)",
          pointerEvents: "none",
        }}
      />

      {/* Crisp Blueprint Grid with Subtle Drift */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          backgroundImage:
            "linear-gradient(to right, rgba(8, 71, 247, 0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(8, 71, 247, 0.045) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          transform: `translate3d(${(Math.sin(frame * 0.008) * 14).toFixed(2)}px, ${(Math.cos(frame * 0.007) * 10).toFixed(2)}px, 0)`,
          maskImage: "radial-gradient(ellipse 84% 78% at 50% 50%, black 42%, transparent 96%)",
          WebkitMaskImage: "radial-gradient(ellipse 84% 78% at 50% 50%, black 42%, transparent 96%)",
          pointerEvents: "none",
        }}
      />

      {/* Subtle Passing Luminous Horizon Sweep */}
      <div
        style={{
          position: "absolute",
          left: "-10%",
          right: "-10%",
          top: `${scanY.toFixed(2)}%`,
          height: 220,
          background:
            "linear-gradient(180deg, transparent 0%, rgba(59, 130, 246, 0.05) 50%, transparent 100%)",
          transform: "rotate(-4deg)",
          pointerEvents: "none",
        }}
      />

      {/* Giant Architectural Orbital Rings */}
      <svg
        width="1920"
        height="1080"
        viewBox="0 0 1920 1080"
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <g transform={`translate(960 540) rotate(${ringRot.toFixed(2)})`}>
          <circle
            cx="0"
            cy="0"
            r="460"
            fill="none"
            stroke="rgba(8, 71, 247, 0.065)"
            strokeWidth="1.5"
            strokeDasharray="10 14"
          />
          <circle
            cx="0"
            cy="0"
            r="640"
            fill="none"
            stroke="rgba(2, 132, 199, 0.055)"
            strokeWidth="1"
          />
        </g>
        <g transform={`translate(960 540) rotate(${ringRotRev.toFixed(2)})`}>
          <circle
            cx="0"
            cy="0"
            r="790"
            fill="none"
            stroke="rgba(37, 99, 235, 0.05)"
            strokeWidth="1.2"
            strokeDasharray="4 18"
          />
        </g>
      </svg>

      {/* Luminous Floating Sapphire Bokeh */}
      {DUST_NODES.map((n) => {
        const dx = Math.sin(frame * n.speed + n.phase) * 18;
        const dy = Math.cos(frame * n.speed * 0.8 + n.phase) * 14;
        return (
          <div
            key={n.id}
            style={{
              position: "absolute",
              left: `${n.xPct}%`,
              top: `${n.yPct}%`,
              width: n.size,
              height: n.size,
              borderRadius: "50%",
              background: n.id % 2 === 0 ? COLORS.brandLight : COLORS.sky,
              opacity: n.opacity,
              transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`,
              boxShadow: `0 0 ${n.size * 2.5}px rgba(37, 99, 235, 0.35)`,
              pointerEvents: "none",
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
