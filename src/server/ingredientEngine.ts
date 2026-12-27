import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { dataSources, ingredients, ingredientSynonyms } from '../db/schema.ts';
import type {
  AllergenAssessment,
  AllergenTableRow,
  DecodedIngredient,
  DietaryProfileData,
  VerificationStatus,
} from '../types/foodscan.ts';

interface DictionaryEntry {
  id: number;
  canonicalName: string;
  displayName: string;
  insCode: string | null;
  eNumber: string | null;
  explanation: string;
  category: string;
  allergenTags: string[];
  isAdditive: boolean;
  sourceName: string;
  sourceUrl: string | null;
  verificationStatus: VerificationStatus;
  synonyms: string[];
}

export async function loadIngredientDictionary(): Promise<DictionaryEntry[]> {
  const [allIngredients, allSynonyms, allSources] = await Promise.all([
    db.select().from(ingredients),
    db.select().from(ingredientSynonyms),
    db.select().from(dataSources),
  ]);

  const sourceMap = new Map(allSources.map((s) => [s.id, s]));
  const synByIng = new Map<number, string[]>();
  for (const syn of allSynonyms) {
    const arr = synByIng.get(syn.ingredientId) ?? [];
    arr.push(syn.synonym.toLowerCase());
    synByIng.set(syn.ingredientId, arr);
  }

  return allIngredients.map((ing) => {
    const source = ing.sourceId ? sourceMap.get(ing.sourceId) : undefined;
    return {
      id: ing.id,
      canonicalName: ing.canonicalName.toLowerCase(),
      displayName: ing.displayName,
      insCode: ing.insCode,
      eNumber: ing.eNumber,
      explanation: ing.explanation,
      category: ing.category,
      allergenTags: ing.allergenTags
        ? ing.allergenTags
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean)
        : [],
      isAdditive: ing.isAdditive,
      sourceName: source?.name ?? 'Reference Dictionary',
      sourceUrl: ing.sourceUrl ?? source?.baseUrl ?? null,
      verificationStatus: (ing.verificationStatus as VerificationStatus) || 'SOURCE_LINKED',
      synonyms: synByIng.get(ing.id) ?? [ing.canonicalName.toLowerCase()],
    };
  });
}

// Split raw ingredient text respecting parentheses so "oil (palm, sunflower)" stays intact
export function tokenizeIngredientText(rawText: string | null | undefined): string[] {
  if (!rawText || !rawText.trim()) return [];
  const cleaned = rawText
    .replace(/\r?\n/g, ' ')
    .replace(/^\s*ingredients\s*[:\-]\s*/i, '')
    .replace(/\.\s*$/, '');

  const tokens: string[] = [];
  let current = '';
  let depth = 0;

  for (const ch of cleaned) {
    if (ch === '(' || ch === '[') depth++;
    else if ((ch === ')' || ch === ']') && depth > 0) depth--;

    if ((ch === ',' || ch === ';') && depth === 0) {
      const trimmed = current.trim().replace(/^[•\-–]\s*/, '');
      if (trimmed.length > 0 && trimmed.length < 180) {
        tokens.push(trimmed);
      }
      current = '';
    } else {
      current += ch;
    }
  }

  const last = current.trim().replace(/^[•\-–]\s*/, '');
  if (last.length > 0 && last.length < 180) {
    tokens.push(last);
  }
  return tokens;
}

function normalizeToken(text: string): string {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b\d+(\.\d+)?\s*%\b/g, ' ')
    .replace(/[^a-z0-9\s\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractAdditiveCodes(text: string): string[] {
  const matches = new Set<string>();
  const insRegex = /\bins\s*(\d{3,4}[a-z]?(?:\([ivx]+\))?)/gi;
  const eRegex = /\be\s*(\d{3,4}[a-z]?)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = insRegex.exec(text)) !== null) {
    matches.add(`ins ${m[1].toLowerCase()}`);
  }
  while ((m = eRegex.exec(text)) !== null) {
    matches.add(`e${m[1].toLowerCase()}`);
  }

  // Indian FSSAI packets often omit "INS" inside additive brackets, e.g.
  // "Raising agents [503(ii) & 500(ii)]" or "Emulsifiers (322, 471, 472e)"
  const isAdditiveClause =
    /\b(emulsifier|emulsifiers|raising agent|raising agents|preservative|preservatives|stabiliser|stabilizer|thickener|acidity regulator|antioxidant|colour|color|flavour enhancer|flavor enhancer|sweetener|humectant|leavening)\b/i.test(
      text,
    );
  if (isAdditiveClause) {
    const groupRegexes = [/\[([^\]]+)\]/g, /\(([^)]+)\)/g];
    for (const groupRegex of groupRegexes) {
      let b: RegExpExecArray | null;
      while ((b = groupRegex.exec(text)) !== null) {
        const codeRegex = /\b(\d{3,4}[a-z]?(?:\([ivx]+\))?)(?![a-z0-9])/gi;
        let c: RegExpExecArray | null;
        while ((c = codeRegex.exec(b[1])) !== null) {
          matches.add(`ins ${c[1].toLowerCase()}`);
        }
      }
    }
  }
  return Array.from(matches);
}

export function decodeIngredients(
  rawText: string | null | undefined,
  dictionary: DictionaryEntry[],
): DecodedIngredient[] {
  const tokens = tokenizeIngredientText(rawText);
  return tokens.map((originalText, idx) => {
    const normalized = normalizeToken(originalText);
    const fullLower = originalText.toLowerCase();
    const codes = extractAdditiveCodes(originalText);

    // 1. Exact INS / E-number match
    if (codes.length > 0) {
      for (const code of codes) {
        const hit = dictionary.find(
          (d) =>
            (d.insCode && d.insCode.toLowerCase().replace(/\s+/g, ' ') === code) ||
            (d.eNumber && d.eNumber.toLowerCase() === code) ||
            d.synonyms.includes(code),
        );
        if (hit) {
          return {
            id: hit.id,
            originalText,
            position: idx + 1,
            isMatched: true,
            confidence: 'HIGH',
            displayName: hit.displayName,
            canonicalName: hit.canonicalName,
            insCode: hit.insCode,
            eNumber: hit.eNumber,
            explanation: hit.explanation,
            category: hit.category,
            isAdditive: hit.isAdditive,
            allergenTags: hit.allergenTags,
            sourceName: hit.sourceName,
            sourceUrl: hit.sourceUrl,
            verificationStatus: hit.verificationStatus,
          };
        }
      }
    }

    // 2. Exact synonym or canonical match
    const exactHit = dictionary.find(
      (d) => d.canonicalName === normalized || d.synonyms.includes(normalized),
    );
    if (exactHit) {
      return {
        id: exactHit.id,
        originalText,
        position: idx + 1,
        isMatched: true,
        confidence: 'HIGH',
        displayName: exactHit.displayName,
        canonicalName: exactHit.canonicalName,
        insCode: exactHit.insCode,
        eNumber: exactHit.eNumber,
        explanation: exactHit.explanation,
        category: exactHit.category,
        isAdditive: exactHit.isAdditive,
        allergenTags: exactHit.allergenTags,
        sourceName: exactHit.sourceName,
        sourceUrl: exactHit.sourceUrl,
        verificationStatus: exactHit.verificationStatus,
      };
    }

    // 3. Partial phrase match (lower confidence — clearly marked as MEDIUM)
    let partialHit: DictionaryEntry | null = null;
    let bestLen = 0;
    for (const d of dictionary) {
      for (const syn of d.synonyms) {
        if (syn.length >= 4 && fullLower.includes(syn) && syn.length > bestLen) {
          partialHit = d;
          bestLen = syn.length;
        }
      }
    }

    if (partialHit) {
      return {
        id: partialHit.id,
        originalText,
        position: idx + 1,
        isMatched: true,
        confidence: 'MEDIUM',
        displayName: partialHit.displayName,
        canonicalName: partialHit.canonicalName,
        insCode: partialHit.insCode,
        eNumber: partialHit.eNumber,
        explanation: partialHit.explanation,
        category: partialHit.category,
        isAdditive: partialHit.isAdditive,
        allergenTags: partialHit.allergenTags,
        sourceName: partialHit.sourceName,
        sourceUrl: partialHit.sourceUrl,
        verificationStatus: 'SOURCE_LINKED',
      };
    }

    // 4. Unknown ingredient — never fabricate explanations!
    return {
      originalText,
      position: idx + 1,
      isMatched: false,
      confidence: 'UNKNOWN',
      displayName: originalText,
      canonicalName: null,
      insCode: codes.find((c) => c.startsWith('ins'))?.toUpperCase() ?? null,
      eNumber: codes.find((c) => c.startsWith('e'))?.toUpperCase() ?? null,
      explanation: 'Not yet mapped in the FoodScan reference dictionary. Original label text preserved.',
      category: 'Unclassified',
      isAdditive: codes.length > 0,
      allergenTags: [],
      sourceName: 'Product Label Text',
      sourceUrl: null,
      verificationStatus: 'UNKNOWN',
    };
  });
}

// Known synonym map for allergen / preference matching
const RESTRICTION_SYNONYMS: Record<string, string[]> = {
  peanut: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'arachis'],
  peanuts: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'arachis'],
  nuts: [
    'nut',
    'nuts',
    'peanut',
    'almond',
    'cashew',
    'walnut',
    'pistachio',
    'hazelnut',
    'pecan',
    'macadamia',
    'brazil nut',
    'pine nut',
    'badam',
    'kaju',
    'pista',
  ],
  'tree nuts': [
    'tree nut',
    'tree nuts',
    'almond',
    'cashew',
    'walnut',
    'pistachio',
    'hazelnut',
    'pecan',
    'macadamia',
    'brazil nut',
    'pine nut',
    'badam',
    'kaju',
    'pista',
  ],
  milk: [
    'milk',
    'dairy',
    'butter',
    'ghee',
    'cream',
    'whey',
    'casein',
    'caseinate',
    'lactose',
    'cheese',
    'yogurt',
    'curd',
    'buttermilk',
    'milkfat',
  ],
  dairy: [
    'milk',
    'dairy',
    'butter',
    'ghee',
    'cream',
    'whey',
    'casein',
    'caseinate',
    'lactose',
    'cheese',
    'yogurt',
    'buttermilk',
    'milkfat',
  ],
  lactose: ['lactose', 'milk', 'whey', 'skimmed milk', 'milk solids', 'buttermilk'],
  gluten: ['gluten', 'wheat', 'maida', 'atta', 'barley', 'rye', 'malt', 'semolina', 'suji', 'spelt'],
  wheat: ['wheat', 'maida', 'atta', 'semolina', 'suji', 'gluten'],
  soy: ['soy', 'soya', 'soybean', 'soybeans', 'soya lecithin', 'soy lecithin', 'ins 322', 'e322', 'tofu'],
  soya: ['soy', 'soya', 'soybean', 'soybeans', 'soya lecithin', 'soy lecithin', 'ins 322', 'e322', 'tofu'],
  egg: ['egg', 'eggs', 'albumen', 'ova', 'egg white', 'egg yolk'],
  eggs: ['egg', 'eggs', 'albumen', 'ova', 'egg white', 'egg yolk'],
  sesame: ['sesame', 'til', 'tahini'],
  mustard: ['mustard', 'rai'],
  sulphites: ['sulphite', 'sulfite', 'sulphites', 'sulfites', 'ins 150d', 'e150d', 'metabisulphite'],
  'palm oil': ['palm oil', 'palmolein', 'palm olein', 'palm fat'],
  sugar: ['sugar', 'sucrose', 'invert sugar', 'glucose syrup', 'liquid glucose'],
  msg: ['msg', 'monosodium glutamate', 'ins 621', 'e621'],
  vegan: ['milk', 'dairy', 'butter', 'ghee', 'whey', 'casein', 'egg', 'eggs', 'honey', 'gelatin', 'lactose'],
  vegetarian: ['gelatin', 'lard', 'tallow', 'anchovy', 'fish', 'meat', 'chicken', 'beef', 'pork', 'carmine'],
  'gluten-free': ['gluten', 'wheat', 'maida', 'atta', 'barley', 'rye', 'malt', 'semolina'],
  'dairy-free': ['milk', 'dairy', 'butter', 'ghee', 'whey', 'casein', 'lactose', 'cheese'],
  'nut-free': ['peanut', 'peanuts', 'groundnut', 'almond', 'cashew', 'walnut', 'pistachio', 'hazelnut', 'nuts'],
};

const DIRECT_DECLARED_TERM_SET = new Set([
  'milk',
  'skimmed milk',
  'whole milk',
  'milk powder',
  'milk solids',
  'whey',
  'casein',
  'caseinate',
  'lactose',
  'butter',
  'ghee',
  'cream',
  'cheese',
  'yogurt',
  'curd',
  'buttermilk',
  'hazelnut',
  'hazelnuts',
  'almond',
  'almonds',
  'cashew',
  'cashews',
  'walnut',
  'walnuts',
  'pistachio',
  'pistachios',
  'pecan',
  'pecans',
  'macadamia',
  'peanut',
  'peanuts',
  'groundnut',
  'groundnuts',
  'wheat',
  'maida',
  'atta',
  'gluten',
  'barley',
  'rye',
  'semolina',
  'suji',
  'soybean',
  'soybeans',
  'soya lecithin',
  'soy lecithin',
  'tofu',
  'egg',
  'eggs',
  'sesame',
  'tahini',
  'mustard',
]);

function expandRestrictionTerms(term: string): string[] {
  const key = term.trim().toLowerCase();
  const base = RESTRICTION_SYNONYMS[key] ?? [];
  return Array.from(new Set([key, ...base]));
}

function matchesWordBoundary(haystack: string, term: string): boolean {
  if (!haystack || !term) return false;
  const escaped = escapeRegex(term);
  return new RegExp(`\\b${escaped}(?:s|es)?\\b`, 'i').test(haystack);
}

export function evaluateAllergenAssessment(params: {
  profile: DietaryProfileData | null;
  productName?: string | null;
  rawIngredientsText: string | null;
  declaredAllergensText: string | null;
  precautionaryText: string | null;
  decodedIngredients: DecodedIngredient[];
  sourceName: string;
  productVerificationStatus: VerificationStatus;
  conflictingClaims?: string[];
}): AllergenAssessment {
  const {
    profile,
    productName,
    rawIngredientsText,
    declaredAllergensText,
    precautionaryText,
    decodedIngredients,
    sourceName,
    productVerificationStatus,
    conflictingClaims = [],
  } = params;

  const restrictionItems: { label: string; kind: string }[] = [];
  if (profile) {
    for (const a of profile.allergens) {
      if (a.allergenName.trim()) {
        restrictionItems.push({ label: a.allergenName.trim(), kind: 'allergen' });
      }
    }
    for (const s of profile.sensitivities) {
      if (s.trim()) restrictionItems.push({ label: s.trim(), kind: 'sensitivity' });
    }
    for (const av of profile.avoidedIngredients) {
      if (av.trim()) restrictionItems.push({ label: av.trim(), kind: 'avoided' });
    }
    for (const pref of profile.dietaryPreferences) {
      const normalized = pref.trim().toLowerCase();
      if (RESTRICTION_SYNONYMS[normalized]) {
        restrictionItems.push({ label: pref.trim(), kind: 'preference' });
      }
    }
  }

  const profileNames = Array.from(new Set(restrictionItems.map((r) => r.label))).join(', ');

  const declaredFindings: AllergenTableRow['findings'] = [];
  const mayContainFindings: AllergenTableRow['findings'] = [];
  const concernFindings: AllergenTableRow['findings'] = [];
  const insufficientFindings: AllergenTableRow['findings'] = [];
  const matchedRestrictions = new Set<string>();

  const declaredLower = (declaredAllergensText ?? '').toLowerCase();
  const tracesLower = (precautionaryText ?? '').toLowerCase();
  const ingredientsLower = (rawIngredientsText ?? '').toLowerCase();
  const nameLower = (productName ?? '').toLowerCase();

  const seenDeclared = new Set<string>();
  const seenTraces = new Set<string>();
  const seenConcern = new Set<string>();

  for (const item of restrictionItems) {
    const terms = expandRestrictionTerms(item.label);

    // 1. Declared allergen: explicit allergen list
    for (const t of terms) {
      if (declaredLower && matchesWordBoundary(declaredLower, t)) {
        const key = `${item.label.toLowerCase()}:declared:${t}`;
        if (!seenDeclared.has(key)) {
          seenDeclared.add(key);
          matchedRestrictions.add(item.label);
          declaredFindings.push({
            term: t.charAt(0).toUpperCase() + t.slice(1),
            matchedRestriction: item.label,
            evidence: `Declared on product record under allergens ("${declaredAllergensText}").`,
            source: sourceName,
            status: productVerificationStatus === 'UNKNOWN' ? 'UNVERIFIED' : 'SOURCE_LINKED',
          });
        }
        break;
      }
    }

    // Ingredient-level inspection
    let foundDirectForRestriction = seenDeclared.size > 0 && Array.from(seenDeclared).some((k) => k.startsWith(`${item.label.toLowerCase()}:`));
    for (const dec of decodedIngredients) {
      const matchesTag = dec.allergenTags.some((tag) => terms.includes(tag));
      const matchedTerm = terms.find(
        (t) => t.length >= 3 && matchesWordBoundary(dec.originalText, t),
      );
      if (matchesTag || matchedTerm) {
        const isDirect =
          (dec.confidence === 'HIGH' && matchesTag) ||
          (matchedTerm !== undefined && DIRECT_DECLARED_TERM_SET.has(matchedTerm.toLowerCase()));
        const key = `${item.label.toLowerCase()}:${dec.originalText.toLowerCase()}`;
        if (isDirect && !seenDeclared.has(key)) {
          seenDeclared.add(key);
          foundDirectForRestriction = true;
          matchedRestrictions.add(item.label);
          declaredFindings.push({
            term: dec.originalText,
            matchedRestriction: item.label,
            evidence: dec.isMatched
              ? `Listed directly in ingredients as ${dec.displayName}.`
              : `Listed directly in the product ingredient text.`,
            source: dec.sourceName || sourceName,
            status: dec.isMatched ? dec.verificationStatus : 'SOURCE_LINKED',
          });
        } else if (!isDirect && !seenDeclared.has(key) && !seenConcern.has(key)) {
          seenConcern.add(key);
          concernFindings.push({
            term: dec.originalText,
            matchedRestriction: item.label,
            evidence: `Partial or indirect match to "${item.label}"; verify derivation on the physical packet.`,
            source: dec.sourceName || sourceName,
            status: dec.confidence === 'UNKNOWN' ? 'UNKNOWN' : 'UNVERIFIED',
          });
        }
      }
    }

    // Safety fallback sweep across full raw ingredient text and product name
    // so long unsplit OCR blobs (common in Indian Open Food Facts records) never evade checks
    if (!foundDirectForRestriction) {
      for (const t of terms) {
        if (!DIRECT_DECLARED_TERM_SET.has(t.toLowerCase())) continue;
        const hitRaw = ingredientsLower && matchesWordBoundary(ingredientsLower, t);
        const hitName = nameLower && matchesWordBoundary(nameLower, t);
        if (hitRaw || hitName) {
          const key = `${item.label.toLowerCase()}:raw:${t}`;
          if (!seenDeclared.has(key)) {
            seenDeclared.add(key);
            matchedRestrictions.add(item.label);
            declaredFindings.push({
              term: t.charAt(0).toUpperCase() + t.slice(1),
              matchedRestriction: item.label,
              evidence: hitRaw
                ? `Found directly inside the full ingredient label text ("${t}").`
                : `Named directly in the product title ("${productName}").`,
              source: sourceName,
              status: 'SOURCE_LINKED',
            });
          }
          break;
        }
      }
    }

    // Special check: soy lecithin uncertainty when user avoids soy
    if (item.label.toLowerCase().includes('soy') && ingredientsLower.includes('lecithin')) {
      const hasGenericLecithin =
        !ingredientsLower.includes('soy lecithin') &&
        !ingredientsLower.includes('soya lecithin') &&
        !ingredientsLower.includes('sunflower lecithin');
      if (hasGenericLecithin) {
        const key = `${item.label.toLowerCase()}:lecithin-source`;
        if (!seenConcern.has(key)) {
          seenConcern.add(key);
          concernFindings.push({
            term: 'Lecithin (source unspecified)',
            matchedRestriction: item.label,
            evidence: 'Label lists lecithin without stating whether it is soy- or sunflower-derived.',
            source: sourceName,
            status: 'UNKNOWN',
          });
        }
      }
    }

    // 2. May contain: explicit precautionary wording ONLY (never inferred!)
    if (tracesLower) {
      for (const t of terms) {
        if (matchesWordBoundary(tracesLower, t)) {
          const key = `${item.label.toLowerCase()}:${t}`;
          if (!seenTraces.has(key)) {
            seenTraces.add(key);
            matchedRestrictions.add(`${item.label} (trace warning)`);
            mayContainFindings.push({
              term: precautionaryText ?? t,
              matchedRestriction: item.label,
              evidence: `Explicit precautionary wording found: "${precautionaryText}".`,
              source: sourceName,
              status: 'SOURCE_LINKED',
            });
          }
          break;
        }
      }
    }
  }

  // If no user profile, still surface explicit product allergen declarations transparently
  if (restrictionItems.length === 0) {
    if (declaredAllergensText && declaredAllergensText.trim()) {
      declaredFindings.push({
        term: declaredAllergensText,
        matchedRestriction: 'Label declaration (no profile set)',
        evidence: 'Declared on product record. Save your Food Profile to highlight personal conflicts.',
        source: sourceName,
        status: 'SOURCE_LINKED',
      });
    }
    if (precautionaryText && precautionaryText.trim()) {
      mayContainFindings.push({
        term: precautionaryText,
        matchedRestriction: 'Label precautionary notice',
        evidence: `Explicit precautionary wording found on record: "${precautionaryText}".`,
        source: sourceName,
        status: 'SOURCE_LINKED',
      });
    }
  }

  // Surface conflicting label/claim records honestly
  if (conflictingClaims.length > 0) {
    concernFindings.push({
      term: `Conflicting information: ${conflictingClaims.join(', ')}`,
      matchedRestriction: 'Verification conflict',
      evidence: 'Conflicting claims or records were logged for this product. Inspect the physical label.',
      source: sourceName,
      status: 'CONFLICT',
    });
  }

  // 4. Insufficient information — never treat missing/unknown data as safe
  const hasIngredients = Boolean(rawIngredientsText && rawIngredientsText.trim());
  if (!hasIngredients) {
    insufficientFindings.push({
      term: 'Missing ingredient list',
      matchedRestriction: restrictionItems.length > 0 ? profileNames : 'All restrictions',
      evidence: 'No ingredient list is available for this product. Absence of a warning does not imply safety.',
      source: sourceName,
      status: 'UNKNOWN',
    });
  } else {
    const unknownCount = decodedIngredients.filter((d) => !d.isMatched).length;
    if (unknownCount > 0) {
      const sample = decodedIngredients
        .filter((d) => !d.isMatched)
        .slice(0, 3)
        .map((d) => d.originalText)
        .join(', ');
      insufficientFindings.push({
        term: `${unknownCount} unmapped ingredient${unknownCount === 1 ? '' : 's'}`,
        matchedRestriction: 'Dictionary gap',
        evidence: `Preserved from label without reference match: ${sample}. Check physical packaging.`,
        source: 'FoodScan Dictionary',
        status: 'UNKNOWN',
      });
    }
    if (productVerificationStatus === 'UNVERIFIED' || productVerificationStatus === 'UNKNOWN') {
      insufficientFindings.push({
        term: 'Incomplete verification',
        matchedRestriction: 'Record provenance',
        evidence: 'Product record is unverified or user-submitted. Confirm directly against the packet.',
        source: sourceName,
        status: productVerificationStatus,
      });
    }
    if (!precautionaryText && !declaredAllergensText && restrictionItems.length > 0) {
      insufficientFindings.push({
        term: 'No separate allergen statement',
        matchedRestriction: 'Precautionary info',
        evidence: 'Source does not provide a separate declared or may-contain allergen statement.',
        source: sourceName,
        status: 'UNKNOWN',
      });
    }
  }

  // Compute dynamic, product-specific summaries for non-triggered rows (no generic definitions)
  const hasAnyLabelInfo = hasIngredients || Boolean(declaredAllergensText?.trim());
  const declaredStatusKind: AllergenTableRow['statusKind'] =
    declaredFindings.length > 0
      ? 'finding'
      : !hasAnyLabelInfo
        ? 'unavailable'
        : 'none';
  const declaredDynamicSummary =
    declaredFindings.length > 0
      ? ''
      : !hasAnyLabelInfo
        ? `Information unavailable — no ingredient list or declared-allergen statement in ${sourceName}.`
        : restrictionItems.length === 0
          ? `No matching finding — no declared allergens listed on ${sourceName}. Save a Food Profile to screen personally.`
          : `No matching finding — none of your restrictions (${profileNames}) appear in declared allergens or direct ingredients.`;

  const mayContainStatusKind: AllergenTableRow['statusKind'] =
    mayContainFindings.length > 0
      ? 'finding'
      : !hasAnyLabelInfo && !precautionaryText?.trim()
        ? 'unavailable'
        : 'none';
  const mayContainDynamicSummary =
    mayContainFindings.length > 0
      ? ''
      : precautionaryText && precautionaryText.trim()
        ? `No matching finding — label states "${precautionaryText}", which does not match your saved restrictions.`
        : !hasAnyLabelInfo
          ? `Information unavailable — no label or precautionary text recorded in ${sourceName}.`
          : `No precautionary statement found on ${sourceName}. Cross-contamination cannot be ruled out.`;

  const concernHasConflict = conflictingClaims.length > 0;
  const concernStatusKind: AllergenTableRow['statusKind'] = concernHasConflict
    ? 'conflict'
    : concernFindings.length > 0
      ? 'finding'
      : !hasIngredients
        ? 'unavailable'
        : 'none';
  const concernDynamicSummary =
    concernFindings.length > 0
      ? ''
      : !hasIngredients
        ? `Information unavailable — ingredient list missing, so ambiguous derivatives could not be checked.`
        : restrictionItems.length === 0
          ? `No matching finding — add restrictions in your Food Profile to screen ambiguous ingredients.`
          : `No matching finding — no ambiguous or partial-match ingredients flagged for ${profileNames}.`;

  const insufficientStatusKind: AllergenTableRow['statusKind'] = concernHasConflict
    ? 'conflict'
    : insufficientFindings.length > 0
      ? 'unavailable'
      : 'none';
  const insufficientDynamicSummary =
    insufficientFindings.length > 0
      ? ''
      : `No matching finding — core ingredient and allergen fields are recorded (${sourceName}, ${productVerificationStatus}).`;

  const rows: AllergenTableRow[] = [
    {
      key: 'declared_allergen',
      label: 'Declared allergen',
      defaultDescription: declaredDynamicSummary,
      statusKind: declaredStatusKind,
      dynamicSummary: declaredDynamicSummary,
      triggered: declaredFindings.length > 0,
      findings: declaredFindings,
    },
    {
      key: 'may_contain',
      label: 'May contain',
      defaultDescription: mayContainDynamicSummary,
      statusKind: mayContainStatusKind,
      dynamicSummary: mayContainDynamicSummary,
      triggered: mayContainFindings.length > 0,
      findings: mayContainFindings,
    },
    {
      key: 'possible_concern',
      label: 'Possible concern',
      defaultDescription: concernDynamicSummary,
      statusKind: concernStatusKind,
      dynamicSummary: concernDynamicSummary,
      triggered: concernFindings.length > 0,
      findings: concernFindings,
    },
    {
      key: 'insufficient_information',
      label: 'Insufficient information',
      defaultDescription: insufficientDynamicSummary,
      statusKind: insufficientStatusKind,
      dynamicSummary: insufficientDynamicSummary,
      triggered: insufficientFindings.length > 0,
      findings: insufficientFindings,
    },
  ];

  const matchedList = Array.from(matchedRestrictions);
  let summaryLabel = 'No matching restriction identified in the available data';
  let summaryLevel: AllergenAssessment['summaryLevel'] = 'clear_in_available_data';

  if (declaredFindings.length > 0 && restrictionItems.length > 0) {
    summaryLabel = `Conflict found: declared ${matchedList.join(', ')}`;
    summaryLevel = 'alert';
  } else if (concernHasConflict) {
    summaryLabel = 'Conflicting information detected in product record';
    summaryLevel = 'caution';
  } else if (mayContainFindings.length > 0 && restrictionItems.length > 0) {
    summaryLabel = `Precautionary warning: ${matchedList.join(', ')}`;
    summaryLevel = 'caution';
  } else if (concernFindings.length > 0) {
    summaryLabel = 'Possible ingredient concern — verify physical label';
    summaryLevel = 'caution';
  } else if (!hasIngredients) {
    summaryLabel = 'Information unavailable — cannot confirm suitability';
    summaryLevel = 'unknown';
  } else if (insufficientFindings.length > 0) {
    summaryLabel = 'No confirmed conflict, but record evidence is incomplete';
    summaryLevel = 'unknown';
  } else if (restrictionItems.length === 0 && declaredFindings.length > 0) {
    summaryLabel = `Declared on label: ${declaredAllergensText}`;
    summaryLevel = 'caution';
  }

  return {
    summaryLabel,
    summaryLevel,
    hasProfile: restrictionItems.length > 0,
    matchedRestrictions: matchedList,
    rows,
    disclaimer:
      'FoodScan provides food-information assistance based on available data and is not medical advice or a guarantee of allergen safety.',
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getSourceIdByCode(code: string): Promise<number | null> {
  const found = await db
    .select()
    .from(dataSources)
    .where(eq(dataSources.code, code))
    .limit(1);
  return found[0]?.id ?? null;
}
