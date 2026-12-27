import { useEffect, useState } from 'react';
import { Camera, FileImage, FileText, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ExtractedLabelResult } from '../server/geminiOcr.ts';

interface LabelOcrViewProps {
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  onOpenReport: (productId: number) => void;
  initialFile?: File | null;
  onConsumeInitialFile?: () => void;
}

export function LabelOcrView({
  isAuthenticated,
  onRequireLogin,
  onOpenReport,
  initialFile,
  onConsumeInitialFile,
}: LabelOcrViewProps) {
  const [mode, setMode] = useState<'image' | 'manual'>('image');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocrRecordId, setOcrRecordId] = useState<number | undefined>();
  const [uncertaintyNotes, setUncertaintyNotes] = useState('');

  // Editable review form (user MUST review OCR output before saving!)
  const [hasDraft, setHasDraft] = useState(false);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [categories, setCategories] = useState('');
  const [rawIngredientsText, setRawIngredientsText] = useState('');
  const [declaredAllergensText, setDeclaredAllergensText] = useState('');
  const [precautionaryText, setPrecautionaryText] = useState('');
  const [claimsText, setClaimsText] = useState('');
  const [nutritionBasis, setNutritionBasis] = useState<
    'per_100g' | 'per_serving' | 'per_package' | 'unknown'
  >('per_100g');
  const [energyKcal, setEnergyKcal] = useState('');
  const [carbohydratesG, setCarbohydratesG] = useState('');
  const [proteinG, setProteinG] = useState('');
  const [totalFatG, setTotalFatG] = useState('');
  const [saturatedFatG, setSaturatedFatG] = useState('');
  const [sugarG, setSugarG] = useState('');
  const [fiberG, setFiberG] = useState('');
  const [sodiumMg, setSodiumMg] = useState('');

  const handleFileChange = (file: File | null) => {
    setSelectedFile(file);
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file) setPreviewUrl(URL.createObjectURL(file));
    else setPreviewUrl(null);
  };

  useEffect(() => {
    if (initialFile) {
      setMode('image');
      handleFileChange(initialFile);
      onConsumeInitialFile?.();
    }
  }, [initialFile]);

  const applyExtracted = (data: ExtractedLabelResult) => {
    setName(data.productName ?? '');
    setBrand(data.brand ?? '');
    setRawIngredientsText(data.rawIngredientsText ?? data.fullRawText ?? '');
    setDeclaredAllergensText(data.declaredAllergensText ?? '');
    setPrecautionaryText(data.precautionaryText ?? '');
    setClaimsText((data.productClaims ?? []).join(', '));
    setNutritionBasis(data.nutritionBasis ?? 'unknown');
    setEnergyKcal(data.nutrition?.energyKcal !== null ? String(data.nutrition.energyKcal) : '');
    setCarbohydratesG(
      data.nutrition?.carbohydratesG !== null ? String(data.nutrition.carbohydratesG) : '',
    );
    setProteinG(data.nutrition?.proteinG !== null ? String(data.nutrition.proteinG) : '');
    setTotalFatG(data.nutrition?.totalFatG !== null ? String(data.nutrition.totalFatG) : '');
    setSaturatedFatG(
      data.nutrition?.saturatedFatG !== null ? String(data.nutrition.saturatedFatG) : '',
    );
    setSugarG(data.nutrition?.sugarG !== null ? String(data.nutrition.sugarG) : '');
    setFiberG(data.nutrition?.fiberG !== null ? String(data.nutrition.fiberG) : '');
    setSodiumMg(data.nutrition?.sodiumMg !== null ? String(data.nutrition.sodiumMg) : '');
    setUncertaintyNotes(data.uncertaintyNotes || '');
    setHasDraft(true);
  };

  const handleExtract = async () => {
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    if (!selectedFile) {
      setError('Please select a JPEG, PNG, or WebP photograph of the back of the pack.');
      return;
    }
    setExtracting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('labelImage', selectedFile);
      const res = await authFetch('/api/ocr/extract', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not extract text from this image.');
        return;
      }
      setOcrRecordId(json.ocrRecordId);
      applyExtracted(json.extracted);
    } catch {
      setError('Upload failed. Ensure the image is under 6 MB and try again.');
    } finally {
      setExtracting(false);
    }
  };

  const parseOptNum = (s: string) => {
    const trimmed = s.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }
    if (!name.trim()) {
      setError('Please enter a product name before generating the report.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const hasAnyNutrition = [
        energyKcal,
        carbohydratesG,
        proteinG,
        totalFatG,
        saturatedFatG,
        sugarG,
        fiberG,
        sodiumMg,
      ].some((v) => v.trim() !== '');

      const res = await authFetch('/api/ocr/commit', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          brand: brand.trim() || null,
          barcode: barcode.trim() || null,
          categories: categories.trim(),
          rawIngredientsText: rawIngredientsText.trim() || null,
          declaredAllergensText: declaredAllergensText.trim() || null,
          precautionaryText: precautionaryText.trim() || null,
          claims: claimsText
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean),
          nutritionBasis,
          nutrition: hasAnyNutrition
            ? {
                energyKcal: parseOptNum(energyKcal),
                carbohydratesG: parseOptNum(carbohydratesG),
                proteinG: parseOptNum(proteinG),
                totalFatG: parseOptNum(totalFatG),
                saturatedFatG: parseOptNum(saturatedFatG),
                sugarG: parseOptNum(sugarG),
                fiberG: parseOptNum(fiberG),
                sodiumMg: parseOptNum(sodiumMg),
              }
            : undefined,
          ocrRecordId,
          sourceType: mode === 'image' ? 'USER_OCR' : 'MANUAL_ENTRY',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not save the reviewed label.');
        return;
      }
      onOpenReport(json.productId);
    } catch {
      setError('Failed to save label data. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Back-of-Pack Intelligence
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          Label Intelligence &amp; OCR
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-stone-600 dark:text-stone-300">
          Photograph the back of a packet to extract ingredients, nutrition figures, and allergen
          declarations. OCR is text extraction, not proof of accuracy — always review and edit
          the extracted fields before saving.
        </p>
      </div>

      {/* Mode switch */}
      <div className="inline-flex rounded-lg border border-stone-300/70 bg-stone-200/50 p-1 dark:border-stone-700 dark:bg-slate-800/70">
        <button
          type="button"
          onClick={() => setMode('image')}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            mode === 'image'
              ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-900 dark:text-stone-100'
              : 'text-stone-600 hover:text-stone-900 dark:text-stone-300'
          }`}
        >
          <FileImage className="h-3.5 w-3.5" />
          Upload Label Photo
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('manual');
            setHasDraft(true);
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
            mode === 'manual'
              ? 'bg-white text-stone-900 shadow-sm dark:bg-slate-900 dark:text-stone-100'
              : 'text-stone-600 hover:text-stone-900 dark:text-stone-300'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Enter Label Text Manually
        </button>
      </div>

      {!isAuthenticated && (
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-lg p-4 text-sm">
          <p className="text-stone-700 dark:text-stone-200">
            Sign in to run back-of-pack OCR extraction and save reviewed labels to PostgreSQL.
          </p>
          <button
            type="button"
            onClick={onRequireLogin}
            className="rounded-md bg-stone-900 px-3.5 py-2 text-xs font-medium text-stone-50 dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
          >
            Sign In
          </button>
        </div>
      )}

      {mode === 'image' && (
        <div className="glass-panel rounded-xl p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-3 md:col-span-6">
              {/* Primary mobile camera capture action */}
              <label
                htmlFor="label-camera-input"
                className="flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-xl bg-[#9a441f] p-5 text-center text-[#fff8f3] shadow-sm transition-colors hover:bg-[#823718] dark:bg-[#a94d25] dark:hover:bg-[#93421e]"
              >
                <Camera className="h-7 w-7" strokeWidth={1.7} />
                <p className="mt-2 font-display text-lg font-semibold">
                  {selectedFile ? 'Retake Back-of-Pack Photo' : 'Open Camera & Photograph Label'}
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  Capture ingredients &amp; nutrition table clearly in good light.
                </p>
                <input
                  id="label-camera-input"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />
              </label>

              {/* Secondary gallery / desktop upload fallback */}
              <div className="flex items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
                <label
                  htmlFor="label-image-input"
                  className="inline-flex cursor-pointer items-center gap-1.5 underline decoration-stone-400 underline-offset-2 hover:text-stone-950 dark:hover:text-white"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose from gallery / upload file
                  <input
                    id="label-image-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      handleFileChange(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                </label>
                <span className="text-[11px] text-stone-500 dark:text-stone-400">
                  Max 6 MB
                </span>
              </div>

              {selectedFile && (
                <p className="truncate font-mono text-[11px] text-stone-600 dark:text-stone-300">
                  Selected: {selectedFile.name}
                </p>
              )}

              <button
                type="button"
                onClick={() => void handleExtract()}
                disabled={extracting || !selectedFile}
                className="w-full rounded-md bg-stone-900 px-4 py-3 text-sm font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200"
              >
                {extracting ? 'Extracting label text…' : 'Extract Label Text (OCR)'}
              </button>
            </div>

            <div className="flex items-center justify-center md:col-span-6">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Captured food label preview"
                  className="max-h-[280px] w-full rounded-lg border border-stone-300 bg-white/85 object-contain dark:border-stone-700"
                />
              ) : (
                <p className="max-w-xs text-center text-xs leading-relaxed text-stone-500 dark:text-stone-400">
                  Your captured back-of-pack photograph will preview here before OCR extraction.
                  You can always review and edit extracted text before generating the report.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="rounded-md border border-[#a44822]/40 bg-[#f8e0d0]/75 px-4 py-3 text-sm text-[#6a280e] dark:border-[#d97745]/40 dark:bg-[#421e13]/75 dark:text-[#f7cfb8]">
          {error}
        </p>
      )}

      {hasDraft && (
        <form onSubmit={(e) => void handleCommit(e)} className="glass-panel space-y-5 rounded-lg p-6">
          <div className="border-b border-stone-300/60 pb-3 dark:border-stone-700/60">
            <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
              Review &amp; Correct Before Analysis
            </h3>
            {uncertaintyNotes && (
              <p className="mt-1 text-xs text-[#8a3a18] dark:text-[#f5c0a3]">
                OCR Uncertainty Notes: {uncertaintyNotes}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">Brand</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Barcode (optional)
              </label>
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="8–14 digits"
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 font-mono text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Category (optional)
              </label>
              <input
                type="text"
                value={categories}
                onChange={(e) => setCategories(e.target.value)}
                placeholder="e.g. Biscuits, Snacks, Breakfast"
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
              Ingredient List (comma-separated, original order)
            </label>
            <textarea
              rows={4}
              value={rawIngredientsText}
              onChange={(e) => setRawIngredientsText(e.target.value)}
              placeholder="e.g. Refined wheat flour (maida), Sugar, Palm oil, Emulsifier (INS 322), Raising agent (INS 500(ii))"
              className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Declared Allergens Statement
              </label>
              <input
                type="text"
                value={declaredAllergensText}
                onChange={(e) => setDeclaredAllergensText(e.target.value)}
                placeholder="e.g. Contains wheat, milk, soy"
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Precautionary / May-Contain Statement
              </label>
              <input
                type="text"
                value={precautionaryText}
                onChange={(e) => setPrecautionaryText(e.target.value)}
                placeholder="e.g. May contain traces of peanuts, tree nuts"
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
              Readable Product Claims (comma-separated, saved as UNVERIFIED)
            </label>
            <input
              type="text"
              value={claimsText}
              onChange={(e) => setClaimsText(e.target.value)}
              placeholder="e.g. Whole grain, No artificial colours"
              className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
            />
          </div>

          <div className="border-t border-stone-300/60 pt-4 dark:border-stone-700/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                Nutrition Values (leave blank if unavailable)
              </p>
              <select
                value={nutritionBasis}
                onChange={(e) =>
                  setNutritionBasis(
                    e.target.value as 'per_100g' | 'per_serving' | 'per_package' | 'unknown',
                  )
                }
                className="rounded-md border border-stone-300 bg-white/90 px-2.5 py-1 text-xs text-stone-800 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
              >
                <option value="per_100g">Per 100 g</option>
                <option value="per_serving">Per serving</option>
                <option value="per_package">Per package</option>
                <option value="unknown">Basis unknown</option>
              </select>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Energy (kcal)', val: energyKcal, set: setEnergyKcal },
                { label: 'Carbs (g)', val: carbohydratesG, set: setCarbohydratesG },
                { label: 'Protein (g)', val: proteinG, set: setProteinG },
                { label: 'Total Fat (g)', val: totalFatG, set: setTotalFatG },
                { label: 'Saturated Fat (g)', val: saturatedFatG, set: setSaturatedFatG },
                { label: 'Sugars (g)', val: sugarG, set: setSugarG },
                { label: 'Fibre (g)', val: fiberG, set: setFiberG },
                { label: 'Sodium (mg)', val: sodiumMg, set: setSodiumMg },
              ].map((f) => (
                <div key={f.label}>
                  <label className="text-[11px] text-stone-600 dark:text-stone-400">{f.label}</label>
                  <input
                    type="number"
                    step="any"
                    value={f.val}
                    onChange={(e) => f.set(e.target.value)}
                    placeholder="—"
                    className="mt-0.5 w-full rounded-md border border-stone-300 bg-white/90 px-2.5 py-1.5 font-mono text-xs tabular-nums text-stone-900 dark:border-stone-600 dark:bg-slate-900/80 dark:text-stone-100"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-stone-900 px-5 py-2.5 text-xs font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200"
            >
              {saving ? 'Saving & Analysing…' : 'Save Reviewed Label & Open Report'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
