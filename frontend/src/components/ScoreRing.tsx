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
  if (score === null) return '#A1A1AA';
  if (score >= 80) return '#34D399';
  if (score >= 65) return '#22D3EE';
  if (score >= 50) return '#FBBF24';
  return '#F87171';
}

export function ScoreRing({
  score,
  grade,
  label,
  size = 176,
  strokeWidth = 10,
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
      // easeOutCubic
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

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const color = getScoreColor(score);

  return (
    <div className="relative inline-flex flex-col items-center justify-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={`Overall health score ${score.toFixed(1)} out of 100, Grade ${grade}, ${label}`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#202735"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: prefersReducedMotion ? strokeDashoffset : circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.85, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-4xl font-bold tracking-tight" style={{ color }}>
            {displayScore.toFixed(1)}
          </span>
          <span className="font-mono text-xs text-[#A1A1AA] mt-0.5">/ 100</span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span
          className="inline-flex items-center rounded-full border px-3 py-0.5 font-mono text-xs font-semibold"
          style={{ borderColor: `${color}66`, color, backgroundColor: `${color}14` }}
        >
          Grade {grade}
        </span>
        <span className="text-sm font-medium text-[#F3F4F6]">{label}</span>
      </div>
    </div>
  );
}
