import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { CategoryScore, Finding } from '../types/repolens';
import { getScoreColor } from './ScoreRing';
import { CheckRow } from './CheckRow';

interface CategoryCardProps {
  category: CategoryScore;
  findings: Finding[];
}

export function CategoryCard({ category, findings }: CategoryCardProps) {
  const [expanded, setExpanded] = useState(false);
  const color = getScoreColor(category.score);
  const scoreDisplay = category.score !== null ? `${category.score.toFixed(1)}` : 'N/A';

  return (
    <div className="chronometer-card rounded-xl transition-colors duration-150 hover:border-[#D6CEBC]/45">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full text-left p-5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B82A6] rounded-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#EFECE4]">{category.label}</h3>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#788290] mt-0.5 tabular-nums">
              Weight {category.weight}% · {category.total_checks} checks
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xl font-semibold tabular-nums" style={{ color }}>
              {scoreDisplay}
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-[#788290]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#788290]" />
            )}
          </div>
        </div>

        <div className="mt-3.5 h-1.5 w-full rounded-full bg-[#1A283A] overflow-hidden border border-[#2B3D54]/60">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${category.score !== null ? Math.max(0, Math.min(100, category.score)) : 0}%`,
              backgroundColor: color,
            }}
          />
        </div>

        <div className="mt-3.5 flex flex-wrap gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] tabular-nums">
          <span className="rounded border border-[#6E9E8B]/35 bg-[#6E9E8B]/10 px-2 py-0.5 text-[#6E9E8B]">
            {category.passed_count} passed
          </span>
          {category.warning_count > 0 && (
            <span className="rounded border border-[#C5A059]/35 bg-[#C5A059]/10 px-2 py-0.5 text-[#C5A059]">
              {category.warning_count} warn
            </span>
          )}
          <span className="rounded border border-[#B86B5E]/35 bg-[#B86B5E]/10 px-2 py-0.5 text-[#B86B5E]">
            {category.failed_count} failed
          </span>
          {category.not_evaluated_count > 0 && (
            <span className="rounded border border-[#606B78]/40 bg-[#1A283A] px-2 py-0.5 text-[#B4B9C2]">
              {category.not_evaluated_count} n/e
            </span>
          )}
        </div>

        <p className="mt-2.5 text-xs text-[#B4B9C2] leading-relaxed">{category.explanation}</p>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[#2B3D54]"
          >
            <div className="p-4 space-y-3 bg-[#0A1018]/50">
              {findings.map((finding) => (
                <CheckRow key={finding.rule_id} finding={finding} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
