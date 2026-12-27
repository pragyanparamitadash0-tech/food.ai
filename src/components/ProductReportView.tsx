import { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, Star, ThumbsUp, Trash2 } from 'lucide-react';
import { authFetch, maybeAuthFetch } from '../lib/firebase.ts';
import type { ProductReport } from '../types/foodscan.ts';
import { AllergenWarningTable } from './AllergenWarningTable.tsx';
import { AlternativesTriangle } from './AlternativesTriangle.tsx';
import { IngredientDecoderTable } from './IngredientDecoderTable.tsx';
import { ParchmentNutritionChart } from './ParchmentNutritionChart.tsx';
import { ProductImage } from './ProductImage.tsx';

interface ProductReportViewProps {
  productId: number;
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  onBack: () => void;
  onSelectProduct: (id: number) => void;
  onSearchProducts: () => void;
  onEditProfile: () => void;
}

export function ProductReportView({
  productId,
  isAuthenticated,
  onRequireLogin,
  onBack,
  onSelectProduct,
  onSearchProducts,
  onEditProfile,
}: ProductReportViewProps) {
  const [report, setReport] = useState<ProductReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingAlts, setRefreshingAlts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Review state
  const [rating, setRating] = useState(4);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<number | null>(null);
  const [editRating, setEditRating] = useState(4);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editReviewMsg, setEditReviewMsg] = useState<string | null>(null);

  // Correction state
  const [corrField, setCorrField] = useState('Ingredients');
  const [corrProposed, setCorrProposed] = useState('');
  const [corrNote, setCorrNote] = useState('');
  const [corrUrl, setCorrUrl] = useState('');
  const [corrMsg, setCorrMsg] = useState<string | null>(null);

  const loadReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await maybeAuthFetch(`/api/products/${productId}/report`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not load product report.');
        return;
      }
      setReport(json);
    } catch {
      setError('Network error while loading product report.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshAlternatives = async () => {
    setRefreshingAlts(true);
    try {
      const res = await maybeAuthFetch(`/api/products/${productId}/alternatives/refresh`, {
        method: 'POST',
      });
      if (res.ok) {
        const json = await res.json();
        setReport((prev) =>
          prev ? { ...prev, alternatives: json.alternatives ?? prev.alternatives } : prev,
        );
      }
    } catch {
      // keep existing alternatives on transient failure
    } finally {
      setRefreshingAlts(false);
    }
  };

  useEffect(() => {
    void loadReport();
  }, [productId, isAuthenticated]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    setSubmittingReview(true);
    setReviewMsg(null);
    try {
      const res = await authFetch('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          rating,
          title: reviewTitle,
          body: reviewBody,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReviewMsg(json.error || 'Could not submit review.');
        return;
      }
      setReviewTitle('');
      setReviewBody('');
      setReviewMsg('Review published. Your Food Critic stats have been updated.');
      await loadReport();
    } catch {
      setReviewMsg('Network error submitting review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleStartEditReview = (review: ProductReport['reviews'][number]) => {
    setEditingReviewId(review.id);
    setEditRating(review.rating);
    setEditTitle(review.title);
    setEditBody(review.body);
    setEditReviewMsg(null);
  };

  const handleSaveReview = async (e: React.FormEvent, reviewId: number) => {
    e.preventDefault();
    if (!isAuthenticated) { onRequireLogin(); return; }
    setEditReviewMsg(null);
    try {
      const res = await authFetch('/api/reviews/' + reviewId, {
        method: 'PATCH',
        body: JSON.stringify({ rating: editRating, title: editTitle, body: editBody }),
      });
      const json = await res.json();
      if (!res.ok) { setEditReviewMsg(json.error || 'Could not update review.'); return; }
      setEditingReviewId(null);
      await loadReport();
    } catch { setEditReviewMsg('Network error updating review.'); }
  };
  const handleDeleteReview = async (reviewId: number) => {
    if (!isAuthenticated) return;
    await authFetch(`/api/reviews/${reviewId}`, { method: 'DELETE' });
    await loadReport();
  };

  const handleToggleHelpful = async (reviewId: number) => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    await authFetch(`/api/reviews/${reviewId}/helpful`, { method: 'POST' });
    await loadReport();
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    setCorrMsg(null);
    try {
      const res = await authFetch('/api/corrections', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          fieldName: corrField,
          proposedValue: corrProposed,
          evidenceNote: corrNote,
          sourceUrl: corrUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCorrMsg(json.error || 'Could not submit correction.');
        return;
      }
      setCorrProposed('');
      setCorrNote('');
      setCorrUrl('');
      setCorrMsg('Correction logged in the integrity ledger for review.');
      await loadReport();
    } catch {
      setCorrMsg('Network error submitting correction.');
    }
  };

  const handleToggleCorrectionHelpful = async (correctionId: number) => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    await authFetch(`/api/corrections/${correctionId}/helpful`, { method: 'POST' });
    await loadReport();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="glass-panel h-28 animate-pulse rounded-lg" />
        <div className="glass-panel h-56 animate-pulse rounded-lg" />
        <div className="glass-panel h-56 animate-pulse rounded-lg" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <div className="glass-panel rounded-lg p-8 text-center">
          <p className="text-sm text-[#8a2e0f] dark:text-[#f5c0a3]">
            {error || 'Report unavailable.'}
          </p>
        </div>
      </div>
    );
  }

  const { product } = report;

  return (
    <article className="mx-auto max-w-4xl space-y-10 pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Dashboard
      </button>

      {/* 1. PRODUCT IDENTITY */}
      <header className="glass-panel rounded-xl p-5 sm:p-7">
        <p className="text-xs font-semibold tracking-wider text-stone-500 dark:text-stone-400">
          Product Research Report
        </p>
        <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-start">
          <ProductImage
            src={product.imageUrl}
            alt={product.name}
            className="h-24 w-24 shrink-0 sm:h-28 sm:w-28"
          />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-3xl font-semibold text-stone-900 sm:text-4xl dark:text-stone-100">
              {product.name}
            </h1>
            <p className="mt-1.5 text-sm text-stone-700 dark:text-stone-300">
              {product.brandName || 'Brand unrecorded'}
              {product.quantity ? ` · ${product.quantity}` : ''}
              {product.barcode ? ` · Barcode ${product.barcode}` : ''}
            </p>
            <p className="mt-1 font-mono text-xs text-stone-500 dark:text-stone-400">
              {product.verificationStatus}
              {product.sourceName ? ` · ${product.sourceName}` : ''}
              {product.averageRating !== null
                ? ` · ${product.averageRating}/5 (${product.reviewCount})`
                : ''}
            </p>
            {product.sourceUrl && (
              <a
                href={product.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-stone-800 underline decoration-stone-400 underline-offset-2 hover:text-stone-950 dark:text-stone-200 dark:hover:text-white"
              >
                Open source record
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </header>

      {/* 2. PERSONALISED RESTRICTION ALERTS */}
      <section id="section-restrictions" className="space-y-3">
        <div className="border-b border-stone-300/70 pb-2 dark:border-stone-700/70">
          <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100">
            Personalised Restriction Alerts
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Dynamic product-specific screening against your saved Food Profile.
          </p>
        </div>
        <AllergenWarningTable
          assessment={report.allergenAssessment}
          onEditProfile={isAuthenticated ? onEditProfile : onRequireLogin}
        />
      </section>

      {/* 3. BETTER ALTERNATIVES (immediately below Restriction Alerts) */}
      <section id="section-alternatives" className="space-y-3">
        <div className="border-b border-stone-300/70 pb-2 dark:border-stone-700/70">
          <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100">
            Better Alternatives
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Three-tier pyramid of Indian alternatives prioritising allergen compatibility and evidence over popularity.
          </p>
        </div>
        <AlternativesTriangle
          alternatives={report.alternatives}
          onSelectProduct={onSelectProduct}
          onRefreshAlternatives={handleRefreshAlternatives}
          refreshing={refreshingAlts}
          onSearchAlternatives={onSearchProducts}
          hasProfile={report.allergenAssessment.hasProfile}
        />
      </section>

      {/* 4. INGREDIENT DECODER */}
      <section id="section-ingredients" className="space-y-3">
        <div className="border-b border-stone-300/70 pb-2 dark:border-stone-700/70">
          <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100">
            Ingredient Decoder
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Plain-language breakdown in label order. Unknown ingredients are never guessed.
          </p>
        </div>
        <IngredientDecoderTable ingredients={report.ingredients} />
      </section>

      {/* 5. NUTRITION COMPOSITION */}
      <section id="section-nutrition" className="space-y-3">
        <div className="border-b border-stone-300/70 pb-2 dark:border-stone-700/70">
          <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100">
            Nutrition Composition
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Actual recorded figures only; missing values are clearly marked unavailable.
          </p>
        </div>
        <ParchmentNutritionChart
          nutrition={report.nutrition}
          servingSize={product.servingSize}
        />
      </section>

      {/* 6. SOURCES AND VERIFICATION */}
      <section id="section-sources" className="space-y-6">
        <div className="border-b border-stone-300/70 pb-2 dark:border-stone-700/70">
          <h2 className="font-display text-2xl font-semibold text-stone-900 dark:text-stone-100">
            Sources and Verification
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Data provenance, unknowns, verification history, corrections, and community notes.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="glass-panel rounded-lg p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Data Limitations &amp; Claims
            </h3>
            <div>
              <p className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                Missing / Unknown Information
              </p>
              {report.transparencyNotes.unknownItems.length > 0 ? (
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-stone-700 dark:text-stone-300">
                  {report.transparencyNotes.unknownItems.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
                  Core label fields are present; independent verification may still be pending.
                </p>
              )}
            </div>

            {report.claims.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                  Label Claims
                </p>
                <div className="mt-1 divide-y divide-stone-200/70 dark:divide-stone-700/60">
                  {report.claims.map((c) => (
                    <div key={c.id} className="py-1.5 text-xs">
                      <p className="font-medium text-stone-900 dark:text-stone-100">
                        {c.claimText}{' '}
                        <span className="font-mono text-[11px] font-normal text-stone-500 dark:text-stone-400">
                          · {c.verificationStatus}
                        </span>
                      </p>
                      <p className="text-stone-600 dark:text-stone-400">{c.evidenceSummary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="glass-panel rounded-lg p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Provenance &amp; Integrity Ledger
            </h3>
            <div className="space-y-2">
              {report.supplyChain.map((s) => (
                <div
                  key={s.id}
                  className="border-b border-stone-200/60 pb-2 text-xs last:border-b-0 dark:border-stone-700/50"
                >
                  <p className="font-mono text-[11px] font-semibold text-stone-700 dark:text-stone-200">
                    {s.stage} · {s.status}
                  </p>
                  <p className="mt-0.5 text-stone-600 dark:text-stone-300">{s.details}</p>
                </div>
              ))}
            </div>

            {report.events.length > 0 && (
              <div className="border-t border-stone-300/60 pt-3 dark:border-stone-700/60">
                <p className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                  Verification Events
                </p>
                <div className="mt-1 space-y-1.5">
                  {report.events.slice(0, 5).map((ev) => (
                    <div key={ev.id} className="text-xs text-stone-600 dark:text-stone-300">
                      <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                        {new Date(ev.createdAt).toLocaleDateString()} · {ev.newStatus}
                      </span>
                      {' — '}
                      {ev.summary}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Community Corrections */}
        <div className="glass-panel rounded-lg p-5 space-y-4">
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Submit a Label Correction
          </h3>
          <form onSubmit={(e) => void handleCorrectionSubmit(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <select
              value={corrField}
              onChange={(e) => setCorrField(e.target.value)}
              className="rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 md:col-span-3 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            >
              <option value="Ingredients">Ingredients</option>
              <option value="Declared allergens">Declared allergens</option>
              <option value="May contain">May contain</option>
              <option value="Nutrition values">Nutrition values</option>
              <option value="Product claim">Product claim</option>
            </select>
            <input
              type="text"
              required
              value={corrProposed}
              onChange={(e) => setCorrProposed(e.target.value)}
              placeholder="Proposed corrected wording or value"
              className="rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 md:col-span-5 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <input
              type="url"
              value={corrUrl}
              onChange={(e) => setCorrUrl(e.target.value)}
              placeholder="Evidence link (optional https://)"
              className="rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 md:col-span-4 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <input
              type="text"
              value={corrNote}
              onChange={(e) => setCorrNote(e.target.value)}
              placeholder="Short note explaining what differs on the physical pack"
              className="rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 md:col-span-9 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <button
              type="submit"
              className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 md:col-span-3 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
            >
              Submit Correction
            </button>
          </form>
          {corrMsg && <p className="text-xs text-stone-700 dark:text-stone-300">{corrMsg}</p>}

          {report.corrections.length > 0 && (
            <div className="divide-y divide-stone-200/70 border-t border-stone-300/60 pt-3 dark:divide-stone-700/60 dark:border-stone-700/60">
              {report.corrections.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-4 py-2.5 text-xs">
                  <div>
                    <p className="font-medium text-stone-900 dark:text-stone-100">
                      {c.fieldName}: {c.proposedValue}
                    </p>
                    <p className="text-stone-500 dark:text-stone-400">
                      {c.authorName} · {c.status}
                      {c.evidenceNote ? ` · ${c.evidenceNote}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleCorrectionHelpful(c.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors ${
                      c.viewerVotedHelpful
                        ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                        : 'border-stone-300 text-stone-600 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-300'
                    }`}
                  >
                    <ThumbsUp className="h-3 w-3" />
                    <span className="tabular-nums">{c.helpfulCount}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Community Reviews */}
        <div className="glass-panel rounded-lg p-5 space-y-5">
          <div>
            <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Community Reviews
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Taste and experience feedback only — never overrides ingredient evidence or allergen
              warnings.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleReviewSubmit(e)}
            className="space-y-3 border-b border-stone-300/60 pb-5 dark:border-stone-700/60"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Your rating:
              </span>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5`}
                  className="p-0.5 text-amber-600 transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-4 w-4 ${star <= rating ? 'fill-current' : 'opacity-30'}`}
                  />
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Headline (optional)"
              className="w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <textarea
              required
              rows={2}
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              placeholder="Share honest notes on texture, sweetness, packaging clarity, or taste."
              className="w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <div className="flex items-center justify-between gap-3">
              {reviewMsg ? (
                <p className="text-xs text-stone-700 dark:text-stone-300">{reviewMsg}</p>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={submittingReview}
                className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
              >
                {submittingReview ? 'Posting…' : 'Post Review'}
              </button>
            </div>
          </form>

          {report.reviews.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No reviews yet for this product.
            </p>
          ) : (
            <div className="divide-y divide-stone-200/70 dark:divide-stone-700/60">
              {report.reviews.map((rev) => (
                <div key={rev.id} className="space-y-1.5 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                        {rev.authorName}
                        <span className="font-normal text-stone-500 dark:text-stone-400">
                          {' '}
                          · {rev.authorTitle} · {rev.rating}/5
                        </span>
                      </p>
                      {rev.title && (
                        <p className="text-sm font-medium text-stone-800 dark:text-stone-100">
                          {rev.title}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleHelpful(rev.id)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors ${
                          rev.viewerVotedHelpful
                            ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                            : 'border-stone-300 text-stone-600 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-300'
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        <span className="tabular-nums">{rev.helpfulCount}</span>
                      </button>
                      {rev.isAuthor && (
                        <button type="button" onClick={() => handleStartEditReview(rev)} aria-label="Edit review" className="rounded-md px-2 py-1 text-[11px] text-stone-600 hover:bg-stone-200/60 dark:text-stone-300">
                          Edit
                        </button>
                      )}
                      {rev.isAuthor && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteReview(rev.id)}
                          aria-label="Delete review"
                          className="rounded-md p-1 text-stone-500 hover:text-red-700 dark:text-stone-400 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {editingReviewId === rev.id ? (
                    <form onSubmit={(e) => void handleSaveReview(e, rev.id)} className="mt-3 space-y-2 rounded-md border border-stone-300/70 p-3 dark:border-stone-700">
                      <label className="block text-xs text-stone-600 dark:text-stone-300">Rating
                        <select value={editRating} onChange={(e) => setEditRating(Number(e.target.value))} className="ml-2 rounded border px-2 py-1 dark:bg-slate-900">
                          {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}/5</option>)}
                        </select>
                      </label>
                      <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={120} placeholder="Review title (optional)" className="w-full rounded border px-3 py-2 text-xs dark:bg-slate-900" />
                      <textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} minLength={5} maxLength={1500} required rows={3} className="w-full rounded border px-3 py-2 text-xs dark:bg-slate-900" />
                      {editReviewMsg && <p className="text-xs text-red-700">{editReviewMsg}</p>}
                      <div className="flex gap-2">
                        <button type="submit" className="rounded bg-stone-900 px-3 py-1.5 text-xs text-white dark:bg-stone-100 dark:text-stone-900">Save changes</button>
                        <button type="button" onClick={() => setEditingReviewId(null)} className="rounded border px-3 py-1.5 text-xs">Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <p className="text-sm text-stone-700 dark:text-stone-300">{rev.body}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </article>
  );
}
