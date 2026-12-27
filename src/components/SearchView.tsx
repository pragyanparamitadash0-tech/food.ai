import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { maybeAuthFetch } from '../lib/firebase.ts';
import type { NormalizedOffProduct } from '../server/openFoodFacts.ts';
import type { ProductSummary } from '../types/foodscan.ts';
import { ProductImage } from './ProductImage.tsx';

interface SearchViewProps {
  onOpenReport: (productId: number) => void;
}

const SUGGESTED_SEARCHES = ['kissan', 'britannia', 'pintola', 'dabur', 'saffola', 'mapro', 'parle', 'amul'];

export function SearchView({ onOpenReport }: SearchViewProps) {
  const [query, setQuery] = useState('');
  const [localProducts, setLocalProducts] = useState<ProductSummary[]>([]);
  const [externalProducts, setExternalProducts] = useState<NormalizedOffProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingBarcode, setImportingBarcode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const runSearch = async (term: string, includeExternal = true) => {
    setLoading(true);
    setError(null);
    setHasSearched(Boolean(term.trim()));
    try {
      const url = `/api/products/search?q=${encodeURIComponent(term.trim())}&external=${includeExternal ? 'true' : 'false'}`;
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Search failed.');
        return;
      }
      setLocalProducts(json.localProducts ?? []);
      setExternalProducts(json.externalProducts ?? []);
      if (json.externalError) setError(json.externalError);
    } catch {
      setError('Could not reach product search right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runSearch('', false);
  }, []);

  const importAndOpen = async (barcode: string) => {
    setImportingBarcode(barcode);
    setError(null);
    try {
      const res = await maybeAuthFetch('/api/products/lookup-barcode', {
        method: 'POST',
        body: JSON.stringify({ barcode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not import this product.');
        return;
      }
      onOpenReport(json.productId);
    } catch {
      setError('Network error importing product.');
    } finally {
      setImportingBarcode(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Archive &amp; Live Lookup
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Manual Product Search
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          Search Indian brands only (GS1 890 barcodes) across FoodScan&apos;s PostgreSQL archive
          and Open Food Facts India live.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(query, true);
        }}
        className="glass-panel flex flex-col gap-3 rounded-lg p-4 sm:flex-row"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search product name or barcode (e.g. oat biscuits, 8901063093522)"
          className="flex-1 rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
        >
          <Search className="h-3.5 w-3.5" />
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-stone-400">
        <span>Try Indian-market queries:</span>
        {SUGGESTED_SEARCHES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setQuery(s);
              void runSearch(s, true);
            }}
            className="rounded border border-stone-300/80 px-2 py-0.5 text-stone-700 hover:bg-stone-200/70 dark:border-stone-600 dark:text-stone-200 dark:hover:bg-slate-700"
          >
            {s}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-md border border-[#a44822]/40 bg-[#f8e0d0]/70 px-4 py-2.5 text-xs text-[#6a280e] dark:border-[#d97745]/40 dark:bg-[#421e13]/70 dark:text-[#f7cfb8]">
          {error}
        </p>
      )}

      {/* Local PostgreSQL Archive */}
      <section className="space-y-3">
        <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
          {hasSearched ? `Saved Archive Matches (${localProducts.length})` : `Recently Analysed Products (${localProducts.length})`}
        </h3>
        {localProducts.length === 0 ? (
          <div className="glass-panel rounded-lg p-6 text-sm text-stone-600 dark:text-stone-300">
            No products saved yet for this query. Search Open Food Facts above or scan a barcode
            to populate your archive with real product records.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {localProducts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onOpenReport(p.id)}
                className="glass-panel flex items-start gap-4 rounded-lg p-4 text-left transition-colors hover:border-stone-500"
              >
                <ProductImage src={p.imageUrl} alt={p.name} className="h-16 w-16 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                    {p.name}
                  </p>
                  <p className="text-xs text-stone-600 dark:text-stone-300">
                    {p.brandName || 'Brand unrecorded'}
                    {p.barcode ? ` · ${p.barcode}` : ''}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-stone-500 dark:text-stone-400">
                    {p.verificationStatus}
                    {p.hasIngredients ? ' · Ingredients' : ' · No ingredients'}
                    {p.hasNutrition ? ' · Nutrition' : ''}
                    {p.averageRating !== null ? ` · ${p.averageRating}/5` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Live Open Food Facts Results */}
      {hasSearched && (
        <section className="space-y-3">
          <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
            Open Food Facts India Live Results ({externalProducts.length})
          </h3>
          {loading ? (
            <div className="glass-panel h-24 animate-pulse rounded-lg" />
          ) : externalProducts.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400">
              No additional Indian-brand matches found.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {externalProducts.map((p) => (
                <div
                  key={p.barcode}
                  className="glass-panel flex items-start gap-4 rounded-lg p-4"
                >
                  <ProductImage src={p.imageUrl} alt={p.name} className="h-16 w-16 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-semibold text-stone-900 dark:text-stone-100">
                      {p.name}
                    </p>
                    <p className="text-xs text-stone-600 dark:text-stone-300">
                      {p.brand || 'Brand unrecorded'} · {p.barcode}
                    </p>
                    <div className="mt-2">
                      <button
                        type="button"
                        disabled={importingBarcode === p.barcode}
                        onClick={() => void importAndOpen(p.barcode)}
                        className="rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
                      >
                        {importingBarcode === p.barcode ? 'Opening…' : 'Open Research Report'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
