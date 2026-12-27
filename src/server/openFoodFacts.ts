function getOffBaseUrl(): string {
  const raw = (process.env['OPEN_FOOD_FACTS_BASE_URL'] || '').trim().replace(/^["']|["']$/g, '').replace(/\/$/, '');
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through to default
    }
  }
  return 'https://world.openfoodfacts.org';
}

export interface NormalizedOffProduct {
  barcode: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  categories: string;
  quantity: string | null;
  servingSize: string | null;
  rawIngredientsText: string | null;
  declaredAllergensText: string | null;
  precautionaryText: string | null;
  sourceUrl: string;
  externalId: string;
  countriesTags: string[];
  nutrition: {
    basis: 'per_100g' | 'per_serving' | 'unknown';
    energyKcal: number | null;
    carbohydratesG: number | null;
    proteinG: number | null;
    totalFatG: number | null;
    saturatedFatG: number | null;
    sugarG: number | null;
    fiberG: number | null;
    sodiumMg: number | null;
    saltG: number | null;
  } | null;
  claims: string[];
}

export function isValidBarcode(code: string): boolean {
  return /^\d{8,14}$/.test(code.trim());
}

/**
 * Checks whether a barcode uses a GS1 India-allocated prefix (890).
 * This is not evidence of manufacturing country, brand origin, or market availability.
 */
export function isIndianBarcode(code: string | null | undefined): boolean {
  if (!code) return false;
  return /^890\d{5,11}$/.test(code.trim());
}

/**
 * Checks Open Food Facts country metadata for India-market availability.
 * GS1 barcode prefixes are intentionally not used as country-of-origin evidence.
 */
export function isIndianProduct(item: {
  barcode?: string | null;
  countriesTags?: string[] | null;
}): boolean {
  return (item.countriesTags ?? []).some((tag) => {
    const normalized = String(tag).toLowerCase().replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim();
    return normalized === 'india';
  });
}

function toNumberOrNull(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v * 100) / 100;
  if (typeof v === 'string' && v.trim() !== '') {
    const parsed = Number(v);
    if (Number.isFinite(parsed)) return Math.round(parsed * 100) / 100;
  }
  return null;
}

function cleanAllergenTags(tags: unknown): string | null {
  if (!Array.isArray(tags) || tags.length === 0) return null;
  const cleaned = tags
    .map((t) =>
      String(t)
        .replace(/^[a-z]{2}:/i, '')
        .replace(/-/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned.join(', ') : null;
}

export function mapOffProduct(raw: Record<string, unknown>, fallbackBarcode?: string): NormalizedOffProduct | null {
  const code = String(raw.code ?? fallbackBarcode ?? '').trim();
  const name = String(raw.product_name ?? raw.product_name_en ?? '').trim();
  if (!code || !name) return null;

  const nutriments = (raw.nutriments ?? {}) as Record<string, unknown>;
  const has100g =
    nutriments.carbohydrates_100g !== undefined ||
    nutriments.proteins_100g !== undefined ||
    nutriments.fat_100g !== undefined ||
    nutriments['energy-kcal_100g'] !== undefined;

  const hasServing =
    !has100g &&
    (nutriments.carbohydrates_serving !== undefined ||
      nutriments.proteins_serving !== undefined ||
      nutriments.fat_serving !== undefined ||
      nutriments['energy-kcal_serving'] !== undefined);

  let nutrition: NormalizedOffProduct['nutrition'] = null;
  if (has100g) {
    const sodiumG = toNumberOrNull(nutriments.sodium_100g);
    const saltG = toNumberOrNull(nutriments.salt_100g);
    nutrition = {
      basis: 'per_100g',
      energyKcal: toNumberOrNull(nutriments['energy-kcal_100g']),
      carbohydratesG: toNumberOrNull(nutriments.carbohydrates_100g),
      proteinG: toNumberOrNull(nutriments.proteins_100g),
      totalFatG: toNumberOrNull(nutriments.fat_100g),
      saturatedFatG: toNumberOrNull(nutriments['saturated-fat_100g']),
      sugarG: toNumberOrNull(nutriments.sugars_100g),
      fiberG: toNumberOrNull(nutriments.fiber_100g),
      sodiumMg: sodiumG !== null ? Math.round(sodiumG * 1000 * 10) / 10 : null,
      saltG,
    };
  } else if (hasServing) {
    const sodiumG = toNumberOrNull(nutriments.sodium_serving);
    const saltG = toNumberOrNull(nutriments.salt_serving);
    nutrition = {
      basis: 'per_serving',
      energyKcal: toNumberOrNull(nutriments['energy-kcal_serving']),
      carbohydratesG: toNumberOrNull(nutriments.carbohydrates_serving),
      proteinG: toNumberOrNull(nutriments.proteins_serving),
      totalFatG: toNumberOrNull(nutriments.fat_serving),
      saturatedFatG: toNumberOrNull(nutriments['saturated-fat_serving']),
      sugarG: toNumberOrNull(nutriments.sugars_serving),
      fiberG: toNumberOrNull(nutriments.fiber_serving),
      sodiumMg: sodiumG !== null ? Math.round(sodiumG * 1000 * 10) / 10 : null,
      saltG,
    };
  }

  const labelTags = Array.isArray(raw.labels_tags) ? raw.labels_tags : [];
  const claims = labelTags
    .slice(0, 6)
    .map((t) =>
      String(t)
        .replace(/^[a-z]{2}:/i, '')
        .replace(/-/g, ' ')
        .trim(),
    )
    .filter(Boolean);

  const imageUrlRaw =
    raw.image_front_url ?? raw.image_url ?? raw.image_front_small_url ?? null;
  const imageUrl =
    typeof imageUrlRaw === 'string' && /^https?:\/\//i.test(imageUrlRaw) ? imageUrlRaw : null;

  return {
    barcode: code,
    name,
    brand: typeof raw.brands === 'string' && raw.brands.trim() ? raw.brands.trim() : null,
    imageUrl,
    categories: typeof raw.categories === 'string' ? raw.categories.slice(0, 400) : '',
    quantity: typeof raw.quantity === 'string' && raw.quantity.trim() ? raw.quantity.trim() : null,
    servingSize:
      typeof raw.serving_size === 'string' && raw.serving_size.trim()
        ? raw.serving_size.trim()
        : null,
    rawIngredientsText:
      typeof raw.ingredients_text_en === 'string' && raw.ingredients_text_en.trim()
        ? raw.ingredients_text_en.trim()
        : typeof raw.ingredients_text === 'string' && raw.ingredients_text.trim()
          ? raw.ingredients_text.trim()
          : null,
    // Keep explicit label declarations separate from allergens inferred from ingredient parsing.
    declaredAllergensText:
      (typeof raw.allergens === 'string' && raw.allergens.trim() ? raw.allergens.trim() : null) ??
      cleanAllergenTags(raw.allergens_tags),
    precautionaryText:
      (typeof raw.traces === 'string' && raw.traces.trim() ? raw.traces.trim() : null) ??
      cleanAllergenTags(raw.traces_tags),
    sourceUrl: `${getOffBaseUrl()}/product/${encodeURIComponent(code)}`,
    externalId: code,
    countriesTags: Array.isArray(raw.countries_tags)
      ? raw.countries_tags.map((c) => String(c).toLowerCase())
      : [],
    nutrition,
    claims,
  };
}

export async function fetchProductByBarcodeFromOff(
  barcode: string,
): Promise<{ product: NormalizedOffProduct | null; error?: string }> {
  const clean = barcode.trim();
  if (!isValidBarcode(clean)) {
    return { product: null, error: 'Invalid barcode format. Use 8 to 14 digits.' };
  }

  try {
    const url = `${getOffBaseUrl()}/api/v2/product/${encodeURIComponent(clean)}.json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FoodScanMVP/1.0 (food-transparency-research)' },
      signal: AbortSignal.timeout(10000),
    });

    if (res.status === 404) return { product: null };
    if (!res.ok) {
      return { product: null, error: `Open Food Facts returned status ${res.status}.` };
    }
    const json = (await res.json()) as { status?: number; product?: Record<string, unknown> };
    if (!json.product || json.status === 0) {
      return { product: null };
    }
    return { product: mapOffProduct(json.product, clean) };
  } catch (err) {
    const e = err as Error & { cause?: { message?: string; code?: string; input?: string }; code?: string; input?: string };
    const detail = e?.cause?.code || e?.code || e?.cause?.message || e?.message || 'unknown error';
    const extra = e?.cause?.input || e?.input || '';
    console.error('Open Food Facts barcode fetch error:', detail, extra, err);
    return {
      product: null,
      error: `Open Food Facts could not be reached right now (${detail}${extra ? ` on ${String(extra).slice(0, 60)}` : ''}). Please try again or scan the label.`,
    };
  }
}

async function fetchOffJsonWithRetry(url: string, retries = 3): Promise<Response> {
  let lastRes: Response | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'FoodScanMVP/1.0 (food-transparency-research-india)' },
      signal: AbortSignal.timeout(9500),
    });
    if (res.status !== 503 && res.status !== 429) {
      return res;
    }
    lastRes = res;
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 550 * (attempt + 1)));
    }
  }
  return lastRes!;
}

const OFF_SEARCH_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'brands',
  'categories',
  'countries_tags',
  'quantity',
  'serving_size',
  'ingredients_text_en',
  'ingredients_text',
  'allergens',
  'allergens_tags',
  'traces',
  'traces_tags',
  'image_front_url',
  'image_url',
  'image_front_small_url',
  'nutriments',
  'labels_tags',
].join(',');

export async function searchProductsByCategoryFromOff(
  categoryTag: string,
  pageSize = 12,
  options?: { indiaOnly?: boolean },
): Promise<{ products: NormalizedOffProduct[]; error?: string }> {
  const clean = categoryTag.trim().toLowerCase();
  if (!clean) return { products: [] };
  const indiaOnly = options?.indiaOnly !== false;

  try {
    const countryParam = indiaOnly ? '&countries_tags_en=india' : '';
    const url = `${getOffBaseUrl()}/api/v2/search?categories_tags_en=${encodeURIComponent(clean)}${countryParam}&page_size=${Math.min(pageSize, 20)}&fields=${OFF_SEARCH_FIELDS}`;
    const res = await fetchOffJsonWithRetry(url, 3);

    if (!res.ok) {
      return { products: [], error: `Open Food Facts India category search returned status ${res.status}.` };
    }
    const json = (await res.json()) as { products?: Record<string, unknown>[] };
    let mapped = (json.products ?? [])
      .map((p) => mapOffProduct(p))
      .filter((p): p is NormalizedOffProduct => p !== null);
    if (indiaOnly) {
      mapped = mapped.filter((p) => isIndianProduct(p));
    }
    return { products: mapped };
  } catch (err) {
    const e = err as Error & { cause?: { message?: string; code?: string }; code?: string };
    const detail = e?.cause?.code || e?.code || e?.cause?.message || e?.message || 'unknown error';
    console.error('Open Food Facts India category search error:', detail, clean);
    return {
      products: [],
      error: `Open Food Facts India category search unavailable (${detail}).`,
    };
  }
}

export async function searchProductsFromOff(
  query: string,
  pageSize = 10,
  options?: { indiaOnly?: boolean },
): Promise<{ products: NormalizedOffProduct[]; error?: string }> {
  const trimmed = query.trim();
  if (!trimmed) return { products: [] };
  const indiaOnly = options?.indiaOnly !== false;

  try {
    const countryFilter = indiaOnly
      ? '&tagtype_0=countries&tag_contains_0=contains&tag_0=india'
      : '';
    const url = `${getOffBaseUrl()}/cgi/search.pl?search_terms=${encodeURIComponent(trimmed)}&search_simple=1&action=process&json=1${countryFilter}&page_size=${Math.min(pageSize, 20)}&fields=${OFF_SEARCH_FIELDS}`;
    const res = await fetchOffJsonWithRetry(url, 3);

    if (!res.ok) {
      return { products: [], error: `Open Food Facts search returned status ${res.status}.` };
    }
    const json = (await res.json()) as { products?: Record<string, unknown>[] };
    let mapped = (json.products ?? [])
      .map((p) => mapOffProduct(p))
      .filter((p): p is NormalizedOffProduct => p !== null);
    if (indiaOnly) {
      mapped = mapped.filter((p) => isIndianProduct(p));
    }
    return { products: mapped };
  } catch (err) {
    const e = err as Error & { cause?: { message?: string; code?: string; input?: string }; code?: string; input?: string };
    const detail = e?.cause?.code || e?.code || e?.cause?.message || e?.message || 'unknown error';
    const extra = e?.cause?.input || e?.input || '';
    console.error('Open Food Facts search error:', detail, extra, err);
    return {
      products: [],
      error: `Open Food Facts India search is temporarily unavailable (${detail}${extra ? ` on ${String(extra).slice(0, 60)}` : ''}).`,
    };
  }
}
