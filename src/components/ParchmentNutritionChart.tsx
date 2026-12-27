import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { NutritionData } from '../types/foodscan.ts';

interface ParchmentNutritionChartProps {
  nutrition: NutritionData | null;
  servingSize: string | null;
}

const MACRO_COLORS: Record<string, string> = {
  Carbohydrates: '#5c2f18',
  Protein: '#1f5a3e',
  'Total fat': '#a65a17',
};

function formatBasis(basis: NutritionData['basis'], servingSize: string | null) {
  if (basis === 'per_100g') return 'Per 100 g';
  if (basis === 'per_serving') {
    return servingSize ? `Per serving (${servingSize})` : 'Per serving';
  }
  if (basis === 'per_package') return 'Per package';
  return 'Basis unavailable';
}

function formatVal(val: number | null, unit: string) {
  return val === null || val === undefined ? 'Unavailable' : `${val} ${unit}`;
}

export function ParchmentNutritionChart({
  nutrition,
  servingSize,
}: ParchmentNutritionChartProps) {
  const macroSlices = nutrition
    ? [
        { name: 'Carbohydrates', value: nutrition.carbohydratesG },
        { name: 'Protein', value: nutrition.proteinG },
        { name: 'Total fat', value: nutrition.totalFatG },
      ].filter((s): s is { name: string; value: number } => s.value !== null && s.value > 0)
    : [];

  const totalMacroG = macroSlices.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="parchment-report overflow-hidden rounded-xl border border-[#7c5633]/40 shadow-sm">
      <img
        src="/src/assets/images/parchment_texture_coffee_1798350147056.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      {/* Stronger warm cream center scrim preserves parchment character while guaranteeing crisp legibility */}
      <div className="relative z-10 bg-[#f6ebd3]/86 p-6 text-[#1a1109] sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[#4d321b]/35 pb-3.5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#54361d]">
              Nutrition Ledger
            </p>
            <h4 className="font-display text-2xl font-bold text-[#1a1109] sm:text-3xl">
              Nutrition Composition
            </h4>
          </div>
          <p className="rounded-md border border-[#4d321b]/30 bg-[#fbf3e1]/90 px-3 py-1 font-mono text-sm font-semibold text-[#2d1c0e]">
            {nutrition ? formatBasis(nutrition.basis, servingSize) : 'Basis unavailable'}
          </p>
        </div>

        {!nutrition ? (
          <div className="py-10 text-center">
            <p className="font-display text-xl font-semibold text-[#24160b]">
              No nutrition table recorded for this product.
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4a3019]">
              FoodScan never estimates or invents missing nutrition figures. Photograph a clearer
              back-of-pack label to record them.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Macronutrient Pie Chart strictly comparing gram values only */}
            <div className="lg:col-span-5">
              {macroSlices.length >= 2 ? (
                <div className="rounded-lg border border-[#54361d]/25 bg-[#fbf3e2]/80 p-4">
                  <p className="text-center text-sm font-semibold text-[#2b1a0c]">
                    Macronutrient Split (grams)
                  </p>
                  <div className="mx-auto mt-2 h-56 w-full max-w-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={macroSlices}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={44}
                          outerRadius={86}
                          stroke="#fbf3e2"
                          strokeWidth={2.5}
                        >
                          {macroSlices.map((entry) => (
                            <Cell
                              key={entry.name}
                              fill={MACRO_COLORS[entry.name] ?? '#6c4d32'}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value) => {
                            if (value === undefined || value === null) return ['Unavailable', ''];
                            const num = Number(value);
                            const pct =
                              totalMacroG > 0 && Number.isFinite(num)
                                ? Math.round((num / totalMacroG) * 100)
                                : null;
                            return [
                              pct !== null ? `${num} g (${pct}% of macros)` : `${num} g`,
                              '',
                            ];
                          }}
                          contentStyle={{
                            backgroundColor: '#fbf3e2',
                            borderColor: '#5c3b1e',
                            color: '#1a1109',
                            fontSize: '13px',
                            fontWeight: 600,
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* High-contrast, large-type legend */}
                  <ul className="mt-3 space-y-2 border-t border-[#54361d]/20 pt-3">
                    {macroSlices.map((s) => {
                      const pct = totalMacroG > 0 ? Math.round((s.value / totalMacroG) * 100) : 0;
                      return (
                        <li
                          key={s.name}
                          className="flex items-center justify-between gap-2 text-sm text-[#1f140b]"
                        >
                          <span className="flex items-center gap-2 font-semibold">
                            <span
                              className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm"
                              style={{ backgroundColor: MACRO_COLORS[s.name] ?? '#6c4d32' }}
                            />
                            {s.name}
                          </span>
                          <span className="font-mono text-sm font-semibold tabular-nums">
                            {s.value} g{' '}
                            <span className="text-xs font-medium text-[#54361d]">({pct}%)</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-3 text-xs leading-relaxed text-[#4f341b]">
                    Compares listed gram macronutrients only (carbohydrates, protein, total fat).
                    Sodium is reported separately below.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border border-[#54361d]/25 bg-[#fbf3e2]/80 p-6 text-center text-sm font-medium text-[#3d2614]">
                  Insufficient comparable gram values to draw a macronutrient chart.
                </div>
              )}
            </div>

            {/* High-Contrast Readable Nutrition Ledger */}
            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-lg border border-[#54361d]/30 bg-[#fbf3e2]/80">
                <dl className="divide-y divide-[#54361d]/25">
                  {[
                    { label: 'Energy', value: formatVal(nutrition.energyKcal, 'kcal'), emphasis: true },
                    { label: 'Carbohydrates', value: formatVal(nutrition.carbohydratesG, 'g') },
                    { label: 'Sugars', value: formatVal(nutrition.sugarG, 'g'), indent: true },
                    { label: 'Protein', value: formatVal(nutrition.proteinG, 'g') },
                    { label: 'Total fat', value: formatVal(nutrition.totalFatG, 'g') },
                    { label: 'Saturated fat', value: formatVal(nutrition.saturatedFatG, 'g'), indent: true },
                    { label: 'Fibre', value: formatVal(nutrition.fiberG, 'g') },
                    {
                      label: 'Sodium (mg — separate unit)',
                      value: formatVal(nutrition.sodiumMg, 'mg'),
                      separate: true,
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className={`flex items-baseline justify-between gap-4 px-4 py-3 ${
                        row.emphasis ? 'bg-[#eedec0]/70' : row.separate ? 'bg-[#f1e5cb]/60' : ''
                      }`}
                    >
                      <dt
                        className={`text-sm sm:text-base ${
                          row.indent
                            ? 'pl-4 font-normal text-[#3b2514]'
                            : 'font-semibold text-[#1a1109]'
                        }`}
                      >
                        {row.label}
                      </dt>
                      <dd
                        className={`font-mono text-sm sm:text-base tabular-nums ${
                          row.value === 'Unavailable'
                            ? 'text-xs italic text-[#694d32] sm:text-sm'
                            : 'font-bold text-[#1a1109]'
                        }`}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
              {nutrition.sourceUrl && (
                <p className="mt-3 text-xs font-medium text-[#3d2614]">
                  Source:{' '}
                  <a
                    href={nutrition.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-[#5c361a]/60 underline-offset-2 hover:text-[#1a1109]"
                  >
                    View external product nutrition record
                  </a>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
