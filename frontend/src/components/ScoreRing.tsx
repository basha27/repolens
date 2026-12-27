import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface ScoreRingProps {
  score: number;
  grade: string;
  label: string;
  size?: number;
  strokeWidth?: number;
}

export function getScoreColor(score: number | null): string {
  if (score === null) return '#606B78';
  if (score >= 80) return '#6E9E8B';
  if (score >= 65) return '#5B82A6';
  if (score >= 50) return '#C5A059';
  return '#B86B5E';
}

const TOTAL_TICKS = 60;

export function ScoreRing({
  score,
  grade,
  label,
  size = 192,
  strokeWidth = 6,
}: ScoreRingProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayScore, setDisplayScore] = useState(prefersReducedMotion ? score : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayScore(score);
      return;
    }

    let rafId = 0;
    const durationMs = 850;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Number((score * eased).toFixed(1)));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayScore(score);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [score, prefersReducedMotion]);

  const cx = size / 2;
  const cy = size / 2;
  const clamped = Math.max(0, Math.min(100, score));
  const color = getScoreColor(score);

  // Concentric horological radii
  const outerBezelR = size * 0.48;
  const tickOuterR = size * 0.445;
  const majorTickInnerR = size * 0.398;
  const minorTickInnerR = size * 0.418;
  const arcRadius = size * 0.348;
  const innerHairlineR = size * 0.305;

  const circumference = 2 * Math.PI * arcRadius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const activeTickLimit = Math.round((clamped / 100) * TOTAL_TICKS);

  // Position of the precision pointer pip at the end of the score arc
  const endAngleRad = ((clamped / 100) * 360 - 90) * (Math.PI / 180);
  const pipX = cx + arcRadius * Math.cos(endAngleRad);
  const pipY = cy + arcRadius * Math.sin(endAngleRad);

  const isCompact = size < 160;

  return (
    <div className="relative inline-flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Overall health score ${score.toFixed(1)} out of 100, Grade ${grade}, ${label}`}
        >
          {/* Outer machined bezel */}
          <circle
            cx={cx}
            cy={cy}
            r={outerBezelR}
            fill="#0F1722"
            stroke="#2B3D54"
            strokeWidth="1"
          />
          <circle
            cx={cx}
            cy={cy}
            r={outerBezelR - 2.2}
            fill="none"
            stroke="#D6CEBC"
            strokeOpacity="0.18"
            strokeWidth="0.75"
          />

          {/* 60 concentric chronometer tick marks */}
          {Array.from({ length: TOTAL_TICKS }).map((_, idx) => {
            const angle = ((idx / TOTAL_TICKS) * 360 - 90) * (Math.PI / 180);
            const isMajor = idx % 5 === 0;
            const rInner = isMajor ? majorTickInnerR : minorTickInnerR;
            const x1 = cx + rInner * Math.cos(angle);
            const y1 = cy + rInner * Math.sin(angle);
            const x2 = cx + tickOuterR * Math.cos(angle);
            const y2 = cy + tickOuterR * Math.sin(angle);
            const isActive = idx <= activeTickLimit && clamped > 0;

            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isMajor ? '#D6CEBC' : isActive ? '#5B82A6' : '#2B3D54'}
                strokeOpacity={isMajor ? (isActive ? 0.85 : 0.42) : isActive ? 0.72 : 0.75}
                strokeWidth={isMajor ? 1.35 : 0.85}
                strokeLinecap="round"
              />
            );
          })}

          {/* Recessed calibrated arc channel */}
          <circle
            cx={cx}
            cy={cy}
            r={arcRadius}
            fill="none"
            stroke="#1A283A"
            strokeWidth={strokeWidth}
          />

          {/* Calibrated score sweep */}
          <g transform={`rotate(-90 ${cx} ${cy})`}>
            <motion.circle
              cx={cx}
              cy={cy}
              r={arcRadius}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="butt"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: prefersReducedMotion ? strokeDashoffset : circumference }}
              animate={{ strokeDashoffset }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.85, ease: [0.22, 1, 0.36, 1] }}
            />
          </g>

          {/* Platinum index pip at active score position */}
          {clamped > 0 && (
            <circle
              cx={pipX}
              cy={pipY}
              r={isCompact ? 2.3 : 2.8}
              fill="#D6CEBC"
              stroke="#0A1018"
              strokeWidth="1"
            />
          )}

          {/* Inner dial hairline */}
          <circle
            cx={cx}
            cy={cy}
            r={innerHairlineR}
            fill="#0A1018"
            fillOpacity="0.65"
            stroke="#2B3D54"
            strokeWidth="0.9"
          />
        </svg>

        {/* Center horological readout with hairline divider & tabular numerals */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span
            className={`font-mono font-semibold tracking-tight tabular-nums leading-none text-[#EFECE4] ${
              isCompact ? 'text-2xl' : 'text-3xl sm:text-[34px]'
            }`}
          >
            {displayScore.toFixed(1)}
          </span>
          <span className="my-1.5 h-px w-10 bg-[#2B3D54]" aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#788290] tabular-nums">
            / 100 IDX
          </span>
        </div>
      </div>

      {/* Brushed platinum grade plaque */}
      <div className="mt-3.5 inline-flex items-center gap-2.5 rounded-md border border-[#D6CEBC]/35 bg-[#131E2C] px-3 py-1 shadow-[inset_0_1px_0_rgba(214,206,188,0.14)]">
        <span
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]"
          style={{ color }}
        >
          Grade {grade}
        </span>
        <span className="h-3 w-px bg-[#2B3D54]" aria-hidden="true" />
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#EFECE4]">
          {label}
        </span>
      </div>
    </div>
  );
}
