import { useEffect, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { authFetch, maybeAuthFetch } from '../lib/firebase.ts';
import type { ReviewItem } from '../types/foodscan.ts';

interface CommunityReviewsViewProps {
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  onOpenProduct: (id: number) => void;
}

export function CommunityReviewsView({
  isAuthenticated,
  onRequireLogin,
  onOpenProduct,
}: CommunityReviewsViewProps) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await maybeAuthFetch('/api/reviews');
      if (res.ok) {
        const json = await res.json();
        setReviews(json.reviews ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [isAuthenticated]);

  const toggleHelpful = async (reviewId: number) => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    await authFetch(`/api/reviews/${reviewId}/helpful`, { method: 'POST' });
    await load();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Consumer Perspective
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Community Reviews
        </h2>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          Authentic product notes contributed by FoodScan members. Ratings reflect consumer
          experience and never override ingredient evidence or allergen warnings.
        </p>
      </div>

      {loading ? (
        <div className="glass-panel h-32 animate-pulse rounded-lg" />
      ) : reviews.length === 0 ? (
        <div className="glass-panel rounded-lg p-8 text-center text-sm text-stone-600 dark:text-stone-300">
          No community reviews submitted yet. Open any Product Research Report to leave the first
          rating and note.
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div key={r.id} className="glass-panel rounded-lg p-5 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(r.productId)}
                    className="font-display text-lg font-semibold text-stone-900 hover:underline dark:text-stone-100"
                  >
                    {r.productName}
                  </button>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {r.authorName} · {r.authorTitle} · {r.rating}/5 ·{' '}
                    {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleHelpful(r.id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    r.viewerVotedHelpful
                      ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                      : 'border-stone-300 text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{r.helpfulCount}</span>
                </button>
              </div>
              {r.title && (
                <p className="text-sm font-semibold text-stone-800 dark:text-stone-100">
                  {r.title}
                </p>
              )}
              <p className="text-sm text-stone-700 dark:text-stone-300">{r.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
