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
    <div className="rounded-xl border border-[#2B3342] bg-[#171C27] transition-colors duration-150 hover:border-[#8B5CF6]/50">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full text-left p-5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#F3F4F6]">{category.label}</h3>
            <p className="font-mono text-xs text-[#A1A1AA] mt-0.5">
              Weight: {category.weight}% · {category.total_checks} checks
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xl font-bold" style={{ color }}>
              {scoreDisplay}
            </span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-[#A1A1AA]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#A1A1AA]" />
            )}
          </div>
        </div>

        <div className="mt-3.5 h-1.5 w-full rounded-full bg-[#202735] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${category.score !== null ? Math.max(0, Math.min(100, category.score)) : 0}%`,
              backgroundColor: color,
            }}
          />
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2 text-xs font-mono">
          <span className="rounded bg-[#34D399]/10 px-2 py-0.5 text-[#34D399]">
            {category.passed_count} passed
          </span>
          {category.warning_count > 0 && (
            <span className="rounded bg-[#FBBF24]/10 px-2 py-0.5 text-[#FBBF24]">
              {category.warning_count} warning
            </span>
          )}
          <span className="rounded bg-[#F87171]/10 px-2 py-0.5 text-[#F87171]">
            {category.failed_count} failed
          </span>
          {category.not_evaluated_count > 0 && (
            <span className="rounded bg-[#202735] px-2 py-0.5 text-[#A1A1AA]">
              {category.not_evaluated_count} not evaluated
            </span>
          )}
        </div>

        <p className="mt-2.5 text-xs text-[#A1A1AA] leading-relaxed">{category.explanation}</p>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-[#2B3342]"
          >
            <div className="p-4 space-y-3 bg-[#0B0D12]/35">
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
