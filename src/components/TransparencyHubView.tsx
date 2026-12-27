import { useEffect, useState } from 'react';

interface LedgerEvent {
  id: number;
  productId: number;
  eventType: string;
  previousStatus: string | null;
  newStatus: string;
  summary: string;
  createdAt: string;
}

interface TransparencyHubViewProps {
  onOpenProduct: (id: number) => void;
}

const STATUS_DEFINITIONS = [
  { status: 'VERIFIED', meaning: 'Supported by sufficiently strong independent evidence.' },
  { status: 'SOURCE_LINKED', meaning: 'A source record is linked, but independent verification is incomplete.' },
  { status: 'UNVERIFIED', meaning: 'A claim, OCR scan, or label detail has not been independently established.' },
  { status: 'CONFLICT', meaning: 'Available sources disagree and require manual review.' },
  { status: 'UNKNOWN', meaning: 'Insufficient information exists to determine accuracy or safety.' },
];

export function TransparencyHubView({ onOpenProduct }: TransparencyHubViewProps) {
  const [events, setEvents] = useState<LedgerEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/transparency/events');
        if (res.ok) {
          const json = await res.json();
          setEvents(json.events ?? []);
        }
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-8 pb-12">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Provenance &amp; Integrity Ledger
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Product Transparency
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-stone-600 dark:text-stone-300">
          FoodScan never marks a product VERIFIED merely because an external API returned it.
          Every status change, label import, and community correction is recorded in PostgreSQL.
        </p>
      </div>

      {/* Exact 5 Verification Statuses */}
      <div className="glass-panel overflow-x-auto rounded-lg">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-stone-300/70 text-xs font-semibold text-stone-600 dark:border-stone-700/70 dark:text-stone-300">
              <th className="px-4 py-3">Verification Status</th>
              <th className="px-4 py-3">What it means in FoodScan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200/70 dark:divide-stone-700/60">
            {STATUS_DEFINITIONS.map((s) => (
              <tr key={s.status}>
                <td className="px-4 py-3 font-mono text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {s.status}
                </td>
                <td className="px-4 py-3 text-stone-700 dark:text-stone-300">{s.meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Integrity Ledger Events */}
      <section className="space-y-3">
        <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
          Recorded Verification Events
        </h3>
        {loading ? (
          <div className="glass-panel h-24 animate-pulse rounded-lg" />
        ) : events.length === 0 ? (
          <div className="glass-panel rounded-lg p-6 text-sm text-stone-600 dark:text-stone-300">
            No verification events logged yet. Look up a barcode or upload a label scan to begin
            building the auditable provenance trail.
          </div>
        ) : (
          <div className="glass-panel divide-y divide-stone-200/70 rounded-lg dark:divide-stone-700/60">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-baseline justify-between gap-2 p-4 text-xs"
              >
                <div>
                  <p className="font-mono text-[11px] font-semibold text-stone-700 dark:text-stone-200">
                    {ev.eventType} · {ev.newStatus}
                    <span className="font-normal text-stone-500 dark:text-stone-400">
                      {' '}
                      · {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </p>
                  <p className="mt-0.5 text-sm text-stone-800 dark:text-stone-100">{ev.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenProduct(ev.productId)}
                  className="font-medium text-stone-800 underline underline-offset-2 dark:text-stone-200 whitespace-nowrap"
                >
                  Open Report
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
