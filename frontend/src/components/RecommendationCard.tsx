import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronUp, Lightbulb } from 'lucide-react';
import type { Recommendation } from '../types/repolens';

interface RecommendationCardProps {
  recommendation: Recommendation;
  defaultExpanded?: boolean;
}

export function RecommendationCard({
  recommendation,
  defaultExpanded = false,
}: RecommendationCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const priorityStyles: Record<string, string> = {
    high: 'border-[#B86B5E]/50 bg-[#B86B5E]/12 text-[#B86B5E]',
    medium: 'border-[#C5A059]/50 bg-[#C5A059]/12 text-[#C5A059]',
    low: 'border-[#5B82A6]/50 bg-[#5B82A6]/12 text-[#5B82A6]',
  };

  return (
    <div className="chronometer-card rounded-xl transition-colors hover:border-[#D6CEBC]/45">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B82A6] rounded-xl"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
                priorityStyles[recommendation.priority] || priorityStyles.low
              }`}
            >
              {recommendation.priority} priority
            </span>
            <span className="font-mono text-xs text-[#D6CEBC]">{recommendation.rule_id}</span>
            <span className="text-xs text-[#788290]">· {recommendation.category_label}</span>
          </div>
          <h4 className="text-sm sm:text-base font-semibold text-[#EFECE4]">
            {recommendation.title}
          </h4>
          <p className="text-xs sm:text-sm text-[#B4B9C2]">{recommendation.problem}</p>
        </div>

        <span className="text-[#788290] shrink-0 mt-1">
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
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
            <div className="p-4 sm:p-5 space-y-4 bg-[#0F1722]/85 text-sm">
              <div>
                <h5 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#788290] mb-1">
                  Why it matters
                </h5>
                <p className="text-[#B4B9C2] leading-relaxed">{recommendation.why_it_matters}</p>
              </div>

              {recommendation.evidence.length > 0 && (
                <div>
                  <h5 className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#788290] mb-1.5">
                    Evidence detected
                  </h5>
                  <ul className="list-disc pl-4 space-y-1 font-mono text-xs text-[#B4B9C2]">
                    {recommendation.evidence.map((ev, idx) => (
                      <li key={idx}>{ev}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-lg border border-[#D6CEBC]/30 bg-[#1A283A]/75 p-3.5 shadow-[inset_0_1px_0_rgba(214,206,188,0.12)]">
                <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D6CEBC] mb-1">
                  <Lightbulb className="w-3.5 h-3.5 text-[#C5A059]" />
                  Suggested Solution
                </div>
                <p className="text-[#EFECE4] leading-relaxed">{recommendation.suggested_fix}</p>
                {recommendation.docs_url && (
                  <Link
                    to={recommendation.docs_url}
                    className="inline-block mt-2 font-mono text-xs uppercase tracking-[0.08em] text-[#5B82A6] hover:text-[#D6CEBC] underline underline-offset-2"
                  >
                    Read rule documentation →
                  </Link>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
