import { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { ProductImage } from './ProductImage.tsx';
import type { AlternativeRecommendation } from '../types/foodscan.ts';

interface AlternativesTriangleProps {
  alternatives: AlternativeRecommendation[];
  onSelectProduct: (id: number) => void;
  onRefreshAlternatives?: () => Promise<void>;
  refreshing?: boolean;
  onSearchAlternatives?: () => void;
  hasProfile?: boolean;
}

type TierNumber = 1 | 2 | 3;

const TIER_META: Record<
  TierNumber,
  {
    shortTitle: string;
    fullTitle: string;
    subtitle: string;
    fillActive: string;
    fillIdle: string;
    borderTone: string;
    cardTone: string;
    textAccent: string;
    emptyText: string;
  }
> = {
  1: {
    shortTitle: 'BEST MATCH',
    fullTitle: 'Tier 1 · Best Match',
    subtitle: 'Strongest ingredient compatibility and transparency in the closest food category.',
    fillActive: 'bg-[#1c5c3f] text-[#f4fbf7] ring-2 ring-[#8ad6b1] shadow-md',
    fillIdle: 'bg-[#26694a]/88 text-[#eef9f3] hover:bg-[#1c5c3f]',
    borderTone: 'border-[#26694a]/40',
    cardTone:
      'border-[#26694a]/35 bg-[#eaf5ef]/90 hover:border-[#1c5c3f] dark:border-[#62b58b]/35 dark:bg-[#122e21]/85',
    textAccent: 'text-[#194c34] dark:text-[#98dfb9]',
    emptyText:
      'No same-category alternative currently meets Tier 1 criteria (complete ingredients, linked source, and zero restriction matches).',
  },
  2: {
    shortTitle: 'GOOD ALTERNATIVES',
    fullTitle: 'Tier 2 · Good Alternatives',
    subtitle: 'Suitable based on available evidence, with minor category, wording, or trace trade-offs.',
    fillActive: 'bg-[#8f5217] text-[#fff8ee] ring-2 ring-[#f3c485] shadow-md',
    fillIdle: 'bg-[#a46120]/90 text-[#fff6ea] hover:bg-[#8f5217]',
    borderTone: 'border-[#a46120]/40',
    cardTone:
      'border-[#a46120]/35 bg-[#faf1e3]/90 hover:border-[#8f5217] dark:border-[#d89c52]/35 dark:bg-[#312110]/85',
    textAccent: 'text-[#7b430d] dark:text-[#f2c48a]',
    emptyText:
      'No Tier 2 alternatives found yet for this category and restriction profile.',
  },
  3: {
    shortTitle: 'OTHER OPTIONS',
    fullTitle: 'Tier 3 · Other Options',
    subtitle: 'Potential alternatives with incomplete ingredient evidence — never assumed allergen-safe.',
    fillActive: 'bg-[#3f4a57] text-[#f5f7fa] ring-2 ring-[#b5c2d1] shadow-md',
    fillIdle: 'bg-[#525f6e]/90 text-[#f1f4f8] hover:bg-[#3f4a57]',
    borderTone: 'border-stone-500/35',
    cardTone:
      'border-stone-400/45 bg-stone-100/90 hover:border-stone-600 dark:border-stone-600/50 dark:bg-slate-800/85',
    textAccent: 'text-stone-700 dark:text-stone-300',
    emptyText:
      'No Tier 3 options with incomplete records listed.',
  },
};

export function AlternativesTriangle({
  alternatives,
  onSelectProduct,
  onRefreshAlternatives,
  refreshing = false,
  onSearchAlternatives,
  hasProfile = false,
}: AlternativesTriangleProps) {
  const tier1 = alternatives.filter((a) => a.tier === 1);
  const tier2 = alternatives.filter((a) => a.tier === 2);
  const tier3 = alternatives.filter((a) => a.tier === 3);

  const byTier: Record<TierNumber, AlternativeRecommendation[]> = {
    1: tier1,
    2: tier2,
    3: tier3,
  };

  const firstPopulatedTier = (): TierNumber => {
    if (tier1.length > 0) return 1;
    if (tier2.length > 0) return 2;
    if (tier3.length > 0) return 3;
    return 1;
  };

  const [activeTier, setActiveTier] = useState<TierNumber>(firstPopulatedTier);

  // When a new product's alternatives load, focus the highest populated tier
  useEffect(() => {
    setActiveTier(firstPopulatedTier());
  }, [alternatives.length, tier1.length, tier2.length, tier3.length]);

  const activeItems = byTier[activeTier];
  const activeMeta = TIER_META[activeTier];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-stone-600 dark:text-stone-400">
          {hasProfile
            ? 'Indian brands only (GS1 890 / Open Food Facts India). Filtered strictly against your Food Profile — confirmed allergen conflicts are excluded. Click a tier to inspect products.'
            : 'Indian brands only (GS1 890 / Open Food Facts India), ranked by ingredient transparency and category match. Save your Food Profile to filter by personal allergens.'}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          {onRefreshAlternatives && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void onRefreshAlternatives()}
              className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white/75 px-3 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-200/70 disabled:opacity-50 dark:border-stone-600 dark:bg-slate-900/75 dark:text-stone-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Checking…' : 'Refresh Live Options'}
            </button>
          )}
          {onSearchAlternatives && (
            <button
              type="button"
              onClick={onSearchAlternatives}
              className="rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
            >
              Search Catalog
            </button>
          )}
        </div>
      </div>

      {/* Visually triangular, colour-differentiated 3-tier clickable pyramid */}
      <div className="glass-panel rounded-xl px-4 py-6 sm:px-6">
        <div className="mx-auto flex max-w-2xl flex-col items-center gap-2 select-none">
          {/* Tier 1: Apex Triangle */}
          <button
            type="button"
            onClick={() => setActiveTier(1)}
            aria-pressed={activeTier === 1}
            style={{ clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)' }}
            className={`flex h-28 w-[62%] min-w-[210px] max-w-[300px] cursor-pointer flex-col items-center justify-end pb-3.5 text-center transition-all duration-150 focus:outline-none sm:h-32 ${
              activeTier === 1 ? TIER_META[1].fillActive : TIER_META[1].fillIdle
            }`}
          >
            <span className="font-mono text-[11px] font-medium opacity-90">TIER 1</span>
            <span className="px-2 text-xs font-bold tracking-wide sm:text-sm">
              {TIER_META[1].shortTitle}
            </span>
            <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
              {tier1.length} {tier1.length === 1 ? 'product' : 'products'}
            </span>
          </button>

          {/* Tier 2: Middle Trapezoid */}
          <button
            type="button"
            onClick={() => setActiveTier(2)}
            aria-pressed={activeTier === 2}
            style={{ clipPath: 'polygon(14% 0%, 86% 0%, 100% 100%, 0% 100%)' }}
            className={`flex h-20 w-[82%] min-w-[255px] max-w-[440px] cursor-pointer flex-col items-center justify-center text-center transition-all duration-150 focus:outline-none sm:h-22 ${
              activeTier === 2 ? TIER_META[2].fillActive : TIER_META[2].fillIdle
            }`}
          >
            <span className="font-mono text-[11px] font-medium opacity-90">TIER 2</span>
            <span className="px-4 text-xs font-bold tracking-wide sm:text-sm">
              {TIER_META[2].shortTitle}
            </span>
            <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
              {tier2.length} {tier2.length === 1 ? 'product' : 'products'}
            </span>
          </button>

          {/* Tier 3: Base Trapezoid */}
          <button
            type="button"
            onClick={() => setActiveTier(3)}
            aria-pressed={activeTier === 3}
            style={{ clipPath: 'polygon(9% 0%, 91% 0%, 100% 100%, 0% 100%)' }}
            className={`flex h-20 w-full max-w-[580px] cursor-pointer flex-col items-center justify-center text-center transition-all duration-150 focus:outline-none sm:h-22 ${
              activeTier === 3 ? TIER_META[3].fillActive : TIER_META[3].fillIdle
            }`}
          >
            <span className="font-mono text-[11px] font-medium opacity-90">TIER 3</span>
            <span className="px-4 text-xs font-bold tracking-wide sm:text-sm">
              {TIER_META[3].shortTitle}
            </span>
            <span className="mt-0.5 font-mono text-xs font-semibold tabular-nums">
              {tier3.length} {tier3.length === 1 ? 'product' : 'products'}
            </span>
          </button>
        </div>

        {/* Expanded real product list for the selected tier */}
        <div className={`mt-6 border-t pt-5 ${activeMeta.borderTone}`}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className={`font-display text-lg font-semibold ${activeMeta.textAccent}`}>
                {activeMeta.fullTitle}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">
                {activeMeta.subtitle}
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              {([1, 2, 3] as TierNumber[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveTier(t)}
                  className={`rounded-md border px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    activeTier === t
                      ? 'border-stone-900 bg-stone-900 text-stone-50 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                      : 'border-stone-300/80 text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-300 dark:hover:bg-slate-800'
                  }`}
                >
                  T{t} ({byTier[t].length})
                </button>
              ))}
            </div>
          </div>

          {activeItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-stone-400/50 bg-stone-100/40 p-5 text-center text-sm text-stone-700 dark:border-stone-600/50 dark:bg-slate-900/40 dark:text-stone-300">
              <p className="font-medium">
                {alternatives.length === 0
                  ? 'No sufficiently supported Indian alternative is available right now.'
                  : activeMeta.emptyText}
              </p>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                FoodScan never invents products or labels an option safe when evidence is
                insufficient.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activeItems.map((item) => (
                <button
                  key={item.product.id}
                  type="button"
                  onClick={() => onSelectProduct(item.product.id)}
                  className={`group flex w-full items-start gap-3.5 rounded-lg border p-4 text-left transition-colors ${activeMeta.cardTone}`}
                >
                  <ProductImage
                    src={item.product.imageUrl}
                    alt={item.product.name}
                    className="h-16 w-16 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <p className={`text-[11px] font-semibold ${activeMeta.textAccent}`}>
                        {item.compatibilityLabel}
                      </p>
                      <ExternalLink className="h-3 w-3 shrink-0 opacity-50 group-hover:opacity-100" />
                    </div>
                    <p className="font-display text-base font-semibold leading-snug text-stone-900 group-hover:underline dark:text-stone-100">
                      {item.product.name}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-300">
                      {item.product.brandName || 'Brand unrecorded'}
                      {item.product.averageRating !== null
                        ? ` · Rating ${item.product.averageRating}/5 (${item.product.reviewCount})`
                        : ''}
                    </p>
                    <p className="text-xs leading-snug text-stone-700 dark:text-stone-200">
                      {item.reason}
                    </p>
                    {item.caveat && (
                      <p className="text-[11px] font-medium text-[#7e3c18] dark:text-[#f2be9d]">
                        Note: {item.caveat}
                      </p>
                    )}
                    <p className="pt-0.5 font-mono text-[11px] text-stone-600 dark:text-stone-400">
                      {item.product.sourceName ?? 'Open Food Facts'} ·{' '}
                      {item.product.verificationStatus}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
