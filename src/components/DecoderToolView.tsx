import { useEffect, useState } from 'react';
import { maybeAuthFetch } from '../lib/firebase.ts';
import type { AllergenAssessment, DecodedIngredient } from '../types/foodscan.ts';
import { AllergenWarningTable } from './AllergenWarningTable.tsx';
import { IngredientDecoderTable } from './IngredientDecoderTable.tsx';

interface DictItem {
  id: number;
  displayName: string;
  insCode: string | null;
  eNumber: string | null;
  explanation: string;
  category: string;
  sourceName: string;
  sourceUrl: string | null;
}

export function DecoderToolView() {
  const [rawText, setRawText] = useState(
    'Refined wheat flour (maida), Sugar, Palm oil, Invert sugar syrup, Emulsifier (INS 322), Raising agent (INS 500(ii)), Maltodextrin, Salt',
  );
  const [declared, setDeclared] = useState('Wheat, Soy');
  const [mayContain, setMayContain] = useState('');
  const [decoded, setDecoded] = useState<DecodedIngredient[] | null>(null);
  const [assessment, setAssessment] = useState<AllergenAssessment | null>(null);
  const [decoding, setDecoding] = useState(false);

  const [dictQuery, setDictQuery] = useState('');
  const [dictionary, setDictionary] = useState<DictItem[]>([]);

  useEffect(() => {
    const load = async () => {
      const res = await fetch(
        `/api/ingredients/dictionary?q=${encodeURIComponent(dictQuery.trim())}`,
      );
      if (res.ok) {
        const json = await res.json();
        setDictionary(json.ingredients ?? []);
      }
    };
    void load();
  }, [dictQuery]);

  const handleDecode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim()) return;
    setDecoding(true);
    try {
      const res = await maybeAuthFetch('/api/ingredients/decode', {
        method: 'POST',
        body: JSON.stringify({
          text: rawText,
          declaredAllergensText: declared || undefined,
          precautionaryText: mayContain || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setDecoded(json.ingredients);
        setAssessment(json.allergenAssessment);
      }
    } finally {
      setDecoding(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Reference &amp; Parsing Engine
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Ingredient Decoder
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          Paste any back-of-pack ingredient list to decode recognised ingredients and INS/E-number
          additives, preserve original text, and run your personal allergen check immediately.
        </p>
      </div>

      <form onSubmit={(e) => void handleDecode(e)} className="glass-panel space-y-4 rounded-lg p-5">
        <div>
          <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
            Ingredient List
          </label>
          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
              Declared Allergens (optional)
            </label>
            <input
              type="text"
              value={declared}
              onChange={(e) => setDeclared(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
              May-Contain Warning (optional)
            </label>
            <input
              type="text"
              value={mayContain}
              onChange={(e) => setMayContain(e.target.value)}
              placeholder="e.g. May contain traces of peanuts"
              className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={decoding}
          className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
        >
          {decoding ? 'Decoding…' : 'Decode Ingredients & Check Profile'}
        </button>
      </form>

      {decoded && (
        <div className="space-y-6">
          <IngredientDecoderTable ingredients={decoded} />
          {assessment && <AllergenWarningTable assessment={assessment} />}
        </div>
      )}

      {/* Searchable Reference Dictionary */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
              INS / E-Number &amp; Ingredient Dictionary
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {dictionary.length} entries sourced from Codex Alimentarius GSFA and FSSAI standards.
            </p>
          </div>
          <input
            type="search"
            value={dictQuery}
            onChange={(e) => setDictQuery(e.target.value)}
            placeholder="Filter by name, INS 322, E471, emulsifier…"
            className="w-full max-w-xs rounded-md border border-stone-300 bg-white/90 px-3 py-1.5 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
          />
        </div>

        <div className="glass-panel overflow-x-auto rounded-lg">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-stone-300/70 text-xs font-semibold text-stone-600 dark:border-stone-700/70 dark:text-stone-300">
                <th className="px-4 py-3">Ingredient</th>
                <th className="px-4 py-3">What it actually means</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/70 dark:divide-stone-700/60">
              {dictionary.slice(0, 40).map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5 align-top font-medium text-stone-900 dark:text-stone-100">
                    {item.displayName}
                    {(item.insCode || item.eNumber) && (
                      <p className="font-mono text-[11px] font-normal text-stone-500 dark:text-stone-400">
                        {[item.insCode, item.eNumber].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-top text-stone-700 dark:text-stone-300">
                    {item.explanation}
                  </td>
                  <td className="px-4 py-2.5 align-top text-xs text-stone-600 dark:text-stone-300">
                    {item.category}
                  </td>
                  <td className="px-4 py-2.5 align-top text-xs">
                    {item.sourceUrl ? (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline decoration-stone-400 underline-offset-2"
                      >
                        {item.sourceName}
                      </a>
                    ) : (
                      item.sourceName
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
