import { useEffect, useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { CriticStats, UserAccount } from '../types/foodscan.ts';

interface FoodCriticCardViewProps {
  onUserUpdated: (u: UserAccount) => void;
  onOpenProduct: (id: number) => void;
}

export function FoodCriticCardView({
  onUserUpdated,
  onOpenProduct,
}: FoodCriticCardViewProps) {
  const [stats, setStats] = useState<CriticStats | null>(null);
  const [titles, setTitles] = useState<string[]>([]);
  const [selectedTitle, setSelectedTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadStats = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/critic/me');
      const json = await res.json();
      if (res.ok) {
        setStats(json.stats);
        setTitles(json.criticTitles || []);
        setSelectedTitle(json.stats.user.criticTitle);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, []);

  const handleSaveTitle = async () => {
    if (!selectedTitle) return;
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ criticTitle: selectedTitle }),
      });
      const json = await res.json();
      if (res.ok) {
        onUserUpdated(json.user);
        await loadStats();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCard = () => {
    if (!stats) return;
    const summary = `${stats.user.displayName} — ${stats.user.criticTitle} on FoodScan (${stats.reviewsCount} reviews, ${stats.correctionsCount} corrections, ${stats.helpfulVotesReceived} helpful votes, ${stats.consumersHelped} consumers helped).`;
    void navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading || !stats) {
    return <div className="glass-panel mx-auto h-64 max-w-2xl animate-pulse rounded-lg" />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-12">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Community Identity
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Food Critic Card
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          Every figure below is computed directly from your real reviews, corrections, and helpful
          votes recorded in PostgreSQL.
        </p>
      </div>

      {/* Collectible vintage editorial card */}
      <div className="mx-auto max-w-xl rounded-xl border border-[#8e744e]/45 bg-[#f7f1e3] p-6 text-[#231a12] shadow-md sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#8e744e]/35 pb-5">
          <div className="space-y-1">
            <p className="font-mono text-[11px] tracking-widest text-[#705633]">
              FOODSCAN PRESS PASS
            </p>
            <h3 className="font-display text-3xl font-semibold text-[#1d140c]">
              {stats.user.displayName}
            </h3>
            <p className="font-display text-base italic text-[#6d451f]">
              {stats.user.criticTitle}
            </p>
          </div>
          <img
            src="/src/assets/images/critic_card_emblem_1798350148518.jpg"
            alt="Food Critic Emblem"
            className="h-24 w-24 shrink-0 rounded-md border border-[#8e744e]/30 object-cover mix-blend-multiply"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 py-6 sm:grid-cols-4">
          {[
            { label: 'Reviews', value: stats.reviewsCount },
            { label: 'Corrections', value: stats.correctionsCount },
            { label: 'Helpful Votes', value: stats.helpfulVotesReceived },
            { label: 'Consumers Helped', value: stats.consumersHelped },
          ].map((m) => (
            <div key={m.label}>
              <p className="font-display text-3xl font-semibold tabular-nums text-[#231a12]">
                {m.value}
              </p>
              <p className="mt-0.5 text-[11px] text-[#6a5236]">{m.label}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#8e744e]/35 pt-4 text-xs text-[#5d462b]">
          <p className="max-w-sm">{stats.impactNote}</p>
          <button
            type="button"
            onClick={handleCopyCard}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#705633]/50 px-3 py-1.5 text-xs font-medium text-[#231a12] hover:bg-[#e9dec4] whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Summary'}
          </button>
        </div>
      </div>

      {/* Title customiser */}
      <div className="glass-panel flex flex-wrap items-end gap-3 rounded-lg p-5">
        <div className="min-w-[240px] flex-1">
          <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
            Choose Your Critic Title
          </label>
          <select
            value={selectedTitle}
            onChange={(e) => setSelectedTitle(e.target.value)}
            className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
          >
            {titles.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void handleSaveTitle()}
          disabled={saving}
          className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
        >
          {saving ? 'Saving…' : 'Update Title'}
        </button>
      </div>

      {/* Recent real contributions */}
      {(stats.recentReviews.length > 0 || stats.recentCorrections.length > 0) && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {stats.recentReviews.length > 0 && (
            <div className="glass-panel rounded-lg p-5 space-y-3">
              <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                Your Recent Reviews
              </h3>
              <div className="divide-y divide-stone-200/70 dark:divide-stone-700/60">
                {stats.recentReviews.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onOpenProduct(r.productId)}
                    className="block w-full py-2 text-left text-xs hover:underline"
                  >
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      {r.productName} · {r.rating}/5
                    </p>
                    <p className="truncate text-stone-600 dark:text-stone-300">{r.body}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {stats.recentCorrections.length > 0 && (
            <div className="glass-panel rounded-lg p-5 space-y-3">
              <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
                Your Submitted Corrections
              </h3>
              <div className="divide-y divide-stone-200/70 dark:divide-stone-700/60">
                {stats.recentCorrections.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenProduct(c.productId)}
                    className="block w-full py-2 text-left text-xs hover:underline"
                  >
                    <p className="font-semibold text-stone-900 dark:text-stone-100">
                      {c.productName} · {c.fieldName}
                    </p>
                    <p className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                      Status: {c.status}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
