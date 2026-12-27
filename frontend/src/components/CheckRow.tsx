import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { CheckStatus, Finding } from '../types/repolens';

interface CheckRowProps {
  finding: Finding;
}

export function StatusBadge({ status }: { status: CheckStatus }) {
  if (status === 'passed') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#6E9E8B]/45 bg-[#6E9E8B]/12 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] font-medium text-[#6E9E8B]">
        <CheckCircle2 className="w-3 h-3" />
        Passed
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#C5A059]/45 bg-[#C5A059]/12 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] font-medium text-[#C5A059]">
        <AlertTriangle className="w-3 h-3" />
        Warning
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#B86B5E]/45 bg-[#B86B5E]/12 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] font-medium text-[#B86B5E]">
        <XCircle className="w-3 h-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded border border-[#606B78]/45 bg-[#1A283A] px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] font-medium text-[#B4B9C2]">
      <HelpCircle className="w-3 h-3 text-[#606B78]" />
      Not Evaluated
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    high: 'text-[#B86B5E] border-[#B86B5E]/40 bg-[#B86B5E]/10',
    medium: 'text-[#C5A059] border-[#C5A059]/40 bg-[#C5A059]/10',
    low: 'text-[#5B82A6] border-[#5B82A6]/40 bg-[#5B82A6]/12',
    info: 'text-[#B4B9C2] border-[#2B3D54] bg-[#1A283A]',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
        styles[severity] || styles.info
      }`}
    >
      {severity}
    </span>
  );
}

export function CheckRow({ finding }: CheckRowProps) {
  return (
    <div className="rounded-lg border border-[#2B3D54] bg-[#0F1722] p-4 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#D6CEBC] font-semibold tracking-wider">
              {finding.rule_id}
            </span>
            <span className="h-3 w-px bg-[#2B3D54]" aria-hidden="true" />
            <h4 className="text-sm font-semibold text-[#EFECE4]">{finding.rule_name}</h4>
          </div>
          <p className="font-mono text-[11px] text-[#788290] tabular-nums">
            {finding.category_label} · Confidence:{' '}
            <span className="text-[#B4B9C2] uppercase">{finding.confidence}</span>
            {finding.max_score > 0 && (
              <>
                {' '}
                · Points:{' '}
                <span className="text-[#D6CEBC]">
                  {finding.score_contribution.toFixed(1)}/{finding.max_score.toFixed(1)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <SeverityBadge severity={finding.severity} />
          <StatusBadge status={finding.status} />
        </div>
      </div>

      <p className="text-sm text-[#B4B9C2] leading-relaxed">{finding.explanation}</p>

      {finding.evidence.length > 0 && (
        <div className="rounded-md border border-[#2B3D54]/80 bg-[#0A1018]/80 px-3 py-2 space-y-1">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#788290]">
            Evidence
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#B4B9C2] font-mono">
            {finding.evidence.map((item, idx) => (
              <li key={idx} className="break-words">
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      {finding.recommendation && (
        <div className="text-xs text-[#EFECE4]/90 bg-[#5B82A6]/10 border border-[#5B82A6]/35 rounded-md px-3 py-2">
          <span className="font-mono uppercase tracking-[0.08em] font-semibold text-[#D6CEBC]">
            Recommendation:{' '}
          </span>
          {finding.recommendation}
          {finding.docs_url && (
            <>
              {' '}
              <Link
                to={finding.docs_url}
                className="underline underline-offset-2 text-[#5B82A6] hover:text-[#D6CEBC]"
              >
                Learn more
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
