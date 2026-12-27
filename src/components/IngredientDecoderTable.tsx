import type { DecodedIngredient } from '../types/foodscan.ts';

interface IngredientDecoderTableProps {
  ingredients: DecodedIngredient[];
}

export function IngredientDecoderTable({ ingredients }: IngredientDecoderTableProps) {
  if (ingredients.length === 0) {
    return (
      <p className="rounded-lg border border-stone-300/60 p-4 text-sm text-stone-600 dark:border-stone-700/60 dark:text-stone-300">
        No ingredient list is available for this record yet. Original text cannot be decoded until
        supplied from Open Food Facts, a label scan, or manual entry.
      </p>
    );
  }

  return (
    <div className="glass-panel overflow-hidden rounded-xl">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-stone-300/70 text-xs font-semibold tracking-wide text-stone-600 dark:border-stone-700/70 dark:text-stone-300">
            <th className="w-[34%] min-w-[130px] px-4 py-3">Ingredient</th>
            <th className="px-4 py-3">What it actually means</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200/70 text-sm dark:divide-stone-700/60">
          {ingredients.map((item, idx) => (
            <tr
              key={`${item.position}-${idx}`}
              className={
                !item.isMatched
                  ? 'bg-amber-900/5 dark:bg-amber-200/5'
                  : 'hover:bg-stone-500/5'
              }
            >
              <td className="px-4 py-3 align-top">
                <p className="font-semibold text-stone-900 dark:text-stone-100">
                  {item.displayName}
                </p>
                {item.originalText.toLowerCase() !== item.displayName.toLowerCase() && (
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                    Label: {item.originalText}
                  </p>
                )}
                {(item.insCode || item.eNumber) && (
                  <p className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    {[item.insCode, item.eNumber].filter(Boolean).join(' · ')}
                  </p>
                )}
              </td>
              <td className="px-4 py-3 align-top text-stone-800 dark:text-stone-200">
                <p className="leading-snug">{item.explanation}</p>
                <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                  {item.category}
                  {' · '}
                  {item.sourceUrl ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-stone-400 underline-offset-2 hover:text-stone-900 dark:hover:text-white"
                    >
                      {item.sourceName}
                    </a>
                  ) : (
                    <span>{item.sourceName}</span>
                  )}
                  {item.confidence === 'MEDIUM' ? ' · Partial match' : ''}
                  {item.confidence === 'UNKNOWN' ? ' · UNKNOWN' : ''}
                </p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
