"use client";

import type { ChamberState, Shell, ShotVisual } from "@/lib/types";

interface RevolverCylinderProps {
  chambers: ChamberState[];
  currentIndex: number;
  rotationDeg: number;
  isSpinning: boolean;
  revealAll: boolean;
  peekedShell: Shell | null;
  overcharge: boolean;
  shotVisual: ShotVisual | null;
  statusLabel?: string;
}

const CHAMBER_ANGLES = [-90, -30, 30, 90, 150, 210];
const ORBIT_R = 66;
const CX = 150;
const CY = 150;

export function RevolverCylinder({
  chambers,
  currentIndex,
  rotationDeg,
  isSpinning,
  revealAll,
  peekedShell,
  overcharge,
  shotVisual,
  statusLabel,
}: RevolverCylinderProps) {
  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Top firing pin / hammer indicator */}
      <div className="relative z-20 -mb-2.5 flex flex-col items-center md:-mb-3">
        <div
          className={`h-2 w-2 rounded-full transition-colors duration-200 md:h-2.5 md:w-2.5 ${
            overcharge
              ? "bg-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.95)]"
              : "bg-amber-500/90 shadow-[0_0_10px_rgba(212,162,76,0.6)]"
          }`}
        />
        <svg width="20" height="14" viewBox="0 0 24 18" className="drop-shadow md:h-[18px] md:w-[24px]">
          <path
            d="M12 17L2 1H22L12 17Z"
            fill={overcharge ? "#fcd34d" : "#d4a24c"}
            stroke="#2a2013"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Burst Ring VFX */}
      <div className="cylinder-stage relative flex items-center justify-center">
        {shotVisual && (shotVisual.kind === "live" || shotVisual.kind === "blank") && (
          <div
            key={shotVisual.nonce}
            className={`pointer-events-none absolute inset-0 rounded-full border-4 ${
              shotVisual.kind === "live"
                ? "animate-flash-live border-red-400 bg-radial from-amber-300/60 via-red-500/35 to-transparent"
                : "animate-flash-blank border-sky-300/80 bg-radial from-sky-200/35 via-slate-400/15 to-transparent"
            }`}
          />
        )}

        {/* Ambient overcharge glow */}
        {overcharge && (
          <div className="pointer-events-none absolute inset-4 rounded-full bg-amber-500/18 blur-2xl animate-subtle-pulse" />
        )}

        <svg
          viewBox="0 0 300 300"
          className="relative z-10 h-full w-full drop-shadow-[0_24px_48px_rgba(0,0,0,0.75)]"
          aria-label="Silinder revolver"
        >
          <defs>
            <radialGradient id="drumBody" cx="42%" cy="35%" r="68%">
              <stop offset="0%" stopColor="#463d34" />
              <stop offset="48%" stopColor="#26201b" />
              <stop offset="100%" stopColor="#120f0c" />
            </radialGradient>
            <linearGradient id="brassRing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f3d085" />
              <stop offset="40%" stopColor="#c4923e" />
              <stop offset="80%" stopColor="#7a571f" />
              <stop offset="100%" stopColor="#dfb05c" />
            </linearGradient>
            <radialGradient id="liveShell" cx="38%" cy="34%" r="70%">
              <stop offset="0%" stopColor="#ff9a85" />
              <stop offset="45%" stopColor="#e5483a" />
              <stop offset="100%" stopColor="#7d1912" />
            </radialGradient>
            <radialGradient id="blankShell" cx="38%" cy="34%" r="70%">
              <stop offset="0%" stopColor="#c6ecff" />
              <stop offset="48%" stopColor="#5ea5c9" />
              <stop offset="100%" stopColor="#1f4961" />
            </radialGradient>
            <radialGradient id="hiddenShell" cx="40%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#6c5d47" />
              <stop offset="60%" stopColor="#3c3328" />
              <stop offset="100%" stopColor="#1c1712" />
            </radialGradient>
            <radialGradient id="emptySlot" cx="50%" cy="50%" r="65%">
              <stop offset="0%" stopColor="#090807" />
              <stop offset="100%" stopColor="#1d1814" />
            </radialGradient>
          </defs>

          {/* Outer static housing shadow rim */}
          <circle
            cx={CX}
            cy={CY}
            r="134"
            fill="none"
            stroke="rgba(212,162,76,0.22)"
            strokeWidth="2"
          />

          {/* Rotating cylinder drum */}
          <g
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transformOrigin: `${CX}px ${CY}px`,
              transition: isSpinning
                ? "transform 1.05s cubic-bezier(0.14, 0.92, 0.22, 1)"
                : "transform 0.42s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            {/* Outer brass bevel */}
            <circle cx={CX} cy={CY} r="124" fill="url(#brassRing)" />
            <circle cx={CX} cy={CY} r="117" fill="url(#drumBody)" />

            {/* Fluted notches between chambers */}
            {CHAMBER_ANGLES.map((angle, i) => {
              const midRad = ((angle + 30) * Math.PI) / 180;
              const fx = CX + Math.cos(midRad) * 114;
              const fy = CY + Math.sin(midRad) * 114;
              return (
                <circle
                  key={`flute-${i}`}
                  cx={fx}
                  cy={fy}
                  r="14"
                  fill="#0e0c0a"
                  stroke="rgba(212,162,76,0.18)"
                  strokeWidth="1.5"
                />
              );
            })}

            {/* Decorative etched ring */}
            <circle
              cx={CX}
              cy={CY}
              r="98"
              fill="none"
              stroke="rgba(212,162,76,0.2)"
              strokeWidth="1"
              strokeDasharray="6 6"
            />

            {/* 6 Chambers */}
            {CHAMBER_ANGLES.map((angle, i) => {
              const rad = (angle * Math.PI) / 180;
              const x = CX + Math.cos(rad) * ORBIT_R;
              const y = CY + Math.sin(rad) * ORBIT_R;
              const chamber = chambers[i] ?? "empty";
              const isSpent = i < currentIndex;
              const isActiveSlot = i === currentIndex && !isSpent && chamber !== "empty";

              let fill = "url(#emptySlot)";
              let ringStroke = "rgba(180,145,86,0.38)";
              let showPrimer = false;
              let primerFill = "#d4a24c";

              if (chamber !== "empty" && !isSpent) {
                if (revealAll) {
                  fill = chamber === "live" ? "url(#liveShell)" : "url(#blankShell)";
                  ringStroke = chamber === "live" ? "#ffad99" : "#a8dfff";
                  showPrimer = true;
                  primerFill = chamber === "live" ? "#ffd27a" : "#e0f2fe";
                } else if (isActiveSlot && peekedShell) {
                  fill = peekedShell === "live" ? "url(#liveShell)" : "url(#blankShell)";
                  ringStroke = peekedShell === "live" ? "#ffad99" : "#a8dfff";
                  showPrimer = true;
                  primerFill = peekedShell === "live" ? "#ffd27a" : "#e0f2fe";
                } else {
                  fill = "url(#hiddenShell)";
                  ringStroke = isActiveSlot ? "#f2cb79" : "rgba(212,162,76,0.5)";
                  showPrimer = true;
                  primerFill = isActiveSlot ? "#e5b864" : "#8e7346";
                }
              }

              return (
                <g key={`chamber-${i}`}>
                  {/* Outer chamber recess */}
                  <circle
                    cx={x}
                    cy={y}
                    r="28"
                    fill="#0d0b09"
                    stroke={
                      isActiveSlot && overcharge
                        ? "#fcd34d"
                        : isActiveSlot
                          ? "rgba(242,203,121,0.75)"
                          : "rgba(212,162,76,0.22)"
                    }
                    strokeWidth={isActiveSlot ? 2.5 : 1.5}
                  />
                  {/* Shell rim */}
                  <circle
                    cx={x}
                    cy={y}
                    r="23"
                    fill={fill}
                    stroke={ringStroke}
                    strokeWidth="2"
                  />
                  {/* Primer cap */}
                  {showPrimer && (
                    <circle
                      cx={x}
                      cy={y}
                      r="7.5"
                      fill={primerFill}
                      stroke="rgba(0,0,0,0.45)"
                      strokeWidth="1.2"
                    />
                  )}
                  {/* Spent X hairline */}
                  {isSpent && (
                    <g opacity="0.28">
                      <line
                        x1={x - 9}
                        y1={y - 9}
                        x2={x + 9}
                        y2={y + 9}
                        stroke="#a8a29e"
                        strokeWidth="1.5"
                      />
                      <line
                        x1={x + 9}
                        y1={y - 9}
                        x2={x - 9}
                        y2={y + 9}
                        stroke="#a8a29e"
                        strokeWidth="1.5"
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Center axle star */}
            <circle cx={CX} cy={CY} r="27" fill="#17130f" stroke="url(#brassRing)" strokeWidth="3" />
            <circle cx={CX} cy={CY} r="14" fill="url(#brassRing)" />
            <circle cx={CX} cy={CY} r="7" fill="#231c15" />
            {CHAMBER_ANGLES.map((angle, i) => {
              const rad = (angle * Math.PI) / 180;
              return (
                <line
                  key={`spoke-${i}`}
                  x1={CX + Math.cos(rad) * 14}
                  y1={CY + Math.sin(rad) * 14}
                  x2={CX + Math.cos(rad) * 26}
                  y2={CY + Math.sin(rad) * 26}
                  stroke="rgba(212,162,76,0.45)"
                  strokeWidth="2"
                />
              );
            })}
          </g>
        </svg>
      </div>

      {/* Subtle status pill below drum */}
      {statusLabel && (
        <div className="mt-1 rounded-full border border-amber-500/25 bg-black/50 px-3 py-0.5 font-mono text-[10px] tracking-[0.14em] text-amber-200/90 uppercase backdrop-blur md:mt-2 md:px-3.5 md:py-1 md:text-[11px]">
          {statusLabel}
        </div>
      )}
    </div>
  );
}
