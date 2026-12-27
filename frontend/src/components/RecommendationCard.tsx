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
    high: 'border-[#F87171]/40 bg-[#F87171]/10 text-[#F87171]',
    medium: 'border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FBBF24]',
    low: 'border-[#22D3EE]/40 bg-[#22D3EE]/10 text-[#22D3EE]',
  };

  return (
    <div className="rounded-xl border border-[#2B3342] bg-[#171C27] transition-colors hover:border-[#8B5CF6]/45">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full text-left p-4 sm:p-5 flex items-start justify-between gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-xl"
      >
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                priorityStyles[recommendation.priority] || priorityStyles.low
              }`}
            >
              {recommendation.priority} priority
            </span>
            <span className="font-mono text-xs text-[#8B5CF6]">{recommendation.rule_id}</span>
            <span className="text-xs text-[#A1A1AA]">· {recommendation.category_label}</span>
          </div>
          <h4 className="text-sm sm:text-base font-semibold text-[#F3F4F6]">
            {recommendation.title}
          </h4>
          <p className="text-xs sm:text-sm text-[#A1A1AA]">{recommendation.problem}</p>
        </div>

        <span className="text-[#A1A1AA] shrink-0 mt-1">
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
            className="overflow-hidden border-t border-[#2B3342]"
          >
            <div className="p-4 sm:p-5 space-y-4 bg-[#11151D]/70 text-sm">
              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-1">
                  Why it matters
                </h5>
                <p className="text-[#F3F4F6]/90 leading-relaxed">{recommendation.why_it_matters}</p>
              </div>

              {recommendation.evidence.length > 0 && (
                <div>
                  <h5 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-1.5">
                    Evidence detected
                  </h5>
                  <ul className="list-disc pl-4 space-y-1 font-mono text-xs text-[#A1A1AA]">
                    {recommendation.evidence.map((ev, idx) => (
                      <li key={idx}>{ev}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/8 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8B5CF6] mb-1">
                  <Lightbulb className="w-3.5 h-3.5" />
                  Suggested Solution
                </div>
                <p className="text-[#F3F4F6] leading-relaxed">{recommendation.suggested_fix}</p>
                {recommendation.docs_url && (
                  <Link
                    to={recommendation.docs_url}
                    className="inline-block mt-2 text-xs text-[#22D3EE] hover:underline"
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
