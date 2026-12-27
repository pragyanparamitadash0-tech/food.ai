import type { AllergenAssessment, AllergenTableRow } from '../types/foodscan.ts';

interface AllergenWarningTableProps {
  assessment: AllergenAssessment;
  compact?: boolean;
  onEditProfile?: () => void;
}

function getStatusBadgeText(row: AllergenTableRow): string | null {
  if (row.triggered) {
    if (row.statusKind === 'conflict') return 'Conflicting information';
    if (row.statusKind === 'unavailable') return 'Information unavailable';
    return null;
  }
  if (row.statusKind === 'unavailable') return 'Information unavailable';
  if (row.statusKind === 'conflict') return 'Conflicting information';
  if (row.key === 'may_contain' && row.dynamicSummary.toLowerCase().includes('no precautionary')) {
    return 'No precautionary statement found';
  }
  return 'No matching finding';
}

export function AllergenWarningTable({
  assessment,
  compact = false,
  onEditProfile,
}: AllergenWarningTableProps) {
  const verdictTone =
    assessment.summaryLevel === 'alert'
      ? 'border-[#9e2f16]/45 bg-[#fce3d7]/90 text-[#6e1b09] dark:border-[#e67f5c]/45 dark:bg-[#491b10]/85 dark:text-[#ffd7c7]'
      : assessment.summaryLevel === 'caution'
        ? 'border-[#a6631b]/40 bg-[#faf0dc]/90 text-[#6c3c09] dark:border-[#e0a255]/40 dark:bg-[#3b2711]/80 dark:text-[#fde2ba]'
        : assessment.summaryLevel === 'unknown'
          ? 'border-stone-500/40 bg-stone-200/80 text-stone-800 dark:border-stone-500/40 dark:bg-slate-800/80 dark:text-stone-200'
          : 'border-[#2f6f51]/35 bg-[#e6f3ec]/90 text-[#194731] dark:border-[#62b58b]/35 dark:bg-[#133022]/80 dark:text-[#bde9d2]';

  return (
    <div className="space-y-3">
      {/* Concise product-specific restriction verdict line */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm ${verdictTone}`}
      >
        <p className="font-semibold">{assessment.summaryLabel}</p>
        {onEditProfile && (
          <button
            type="button"
            onClick={onEditProfile}
            className="text-xs font-medium underline underline-offset-2 opacity-90 hover:opacity-100 whitespace-nowrap"
          >
            {assessment.hasProfile ? 'Edit Food Profile' : 'Set your Food Profile'}
          </button>
        )}
      </div>

      {/* Exact 4-row, 2-column ember-frosted allergen warning table */}
      <div className="ember-frosted overflow-x-auto rounded-lg">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[#a44822]/35 text-xs font-semibold tracking-wide text-[#5f220b] dark:border-[#d97745]/40 dark:text-[#fbd3bc]">
              <th className="w-[28%] min-w-[140px] px-4 py-3 align-top">Category</th>
              <th className="px-4 py-3 align-top">What FoodScan displays</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#a44822]/25 dark:divide-[#d97745]/25">
            {assessment.rows.map((row) => {
              const statusTag = getStatusBadgeText(row);
              return (
                <tr
                  key={row.key}
                  className={
                    row.triggered
                      ? row.statusKind === 'conflict'
                        ? 'bg-[#b33818]/20 dark:bg-[#e05d3a]/22'
                        : 'bg-[#b44b22]/16 dark:bg-[#d97745]/20'
                      : 'bg-transparent'
                  }
                >
                  <td className="px-4 py-3.5 align-top text-sm font-semibold text-[#531b08] dark:text-[#fde2d3]">
                    {row.label}
                  </td>
                  <td className="px-4 py-3.5 align-top text-sm text-[#381b10] dark:text-[#f3e1d6]">
                    {row.triggered ? (
                      <div className="space-y-2.5">
                        {row.findings.map((finding, idx) => (
                          <div
                            key={idx}
                            className={
                              idx > 0 ? 'border-t border-[#a44822]/20 pt-2.5' : ''
                            }
                          >
                            <p className="font-semibold text-[#5a1c07] dark:text-[#ffe0cf]">
                              {finding.term}
                              {finding.matchedRestriction && (
                                <span className="font-normal text-[#78341b] dark:text-[#efc4aa]">
                                  {' '}
                                  · matches {finding.matchedRestriction}
                                </span>
                              )}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-[#4b2314] dark:text-[#f0d8ca]">
                              {finding.evidence}
                            </p>
                            {!compact && (
                              <p className="mt-1 font-mono text-[11px] text-[#73371e] dark:text-[#e3b59b]">
                                Source: {finding.source} · {finding.status}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-0.5">
                        {statusTag && (
                          <p className="text-xs font-semibold text-[#6e3a23] dark:text-[#e8c3ad]">
                            {statusTag}
                          </p>
                        )}
                        <p className="text-xs leading-relaxed text-[#522e1f] dark:text-[#e0c7b8]">
                          {row.dynamicSummary || row.defaultDescription}
                        </p>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-stone-600 dark:text-stone-400">{assessment.disclaimer}</p>
    </div>
  );
}
