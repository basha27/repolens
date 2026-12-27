import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { CheckStatus, Finding } from '../types/repolens';

interface CheckRowProps {
  finding: Finding;
}

export function StatusBadge({ status }: { status: CheckStatus }) {
  if (status === 'passed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-0.5 text-xs font-medium text-[#34D399]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Passed
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-2.5 py-0.5 text-xs font-medium text-[#FBBF24]">
        <AlertTriangle className="w-3.5 h-3.5" />
        Warning
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#F87171]/35 bg-[#F87171]/10 px-2.5 py-0.5 text-xs font-medium text-[#F87171]">
        <XCircle className="w-3.5 h-3.5" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#2B3342] bg-[#202735] px-2.5 py-0.5 text-xs font-medium text-[#A1A1AA]">
      <HelpCircle className="w-3.5 h-3.5" />
      Not Evaluated
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    high: 'text-[#F87171] border-[#F87171]/30 bg-[#F87171]/10',
    medium: 'text-[#FBBF24] border-[#FBBF24]/30 bg-[#FBBF24]/10',
    low: 'text-[#22D3EE] border-[#22D3EE]/30 bg-[#22D3EE]/10',
    info: 'text-[#A1A1AA] border-[#2B3342] bg-[#202735]',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide ${
        styles[severity] || styles.info
      }`}
    >
      {severity}
    </span>
  );
}

export function CheckRow({ finding }: CheckRowProps) {
  return (
    <div className="rounded-lg border border-[#2B3342] bg-[#11151D] p-4 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#8B5CF6] font-semibold">{finding.rule_id}</span>
            <h4 className="text-sm font-semibold text-[#F3F4F6]">{finding.rule_name}</h4>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            {finding.category_label} · Confidence:{' '}
            <span className="font-mono text-[#F3F4F6]/80">{finding.confidence}</span>
            {finding.max_score > 0 && (
              <>
                {' '}
                · Points:{' '}
                <span className="font-mono text-[#F3F4F6]/80">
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

      <p className="text-sm text-[#F3F4F6]/90 leading-relaxed">{finding.explanation}</p>

      {finding.evidence.length > 0 && (
        <div className="rounded-md border border-[#2B3342]/70 bg-[#0B0D12]/60 px-3 py-2 space-y-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
            Evidence
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#A1A1AA] font-mono">
            {finding.evidence.map((item, idx) => (
              <li key={idx} className="break-words">
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}

      {finding.recommendation && (
        <div className="text-xs text-[#22D3EE]/90 bg-[#22D3EE]/5 border border-[#22D3EE]/20 rounded-md px-3 py-2">
          <span className="font-semibold text-[#22D3EE]">Recommendation: </span>
          {finding.recommendation}
          {finding.docs_url && (
            <>
              {' '}
              <Link
                to={finding.docs_url}
                className="underline underline-offset-2 text-[#8B5CF6] hover:text-[#A78BFA]"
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
