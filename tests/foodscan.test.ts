import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeIngredients,
  evaluateAllergenAssessment,
  extractAdditiveCodes,
  tokenizeIngredientText,
} from '../src/server/ingredientEngine.ts';
import {
  isIndianBarcode,
  isIndianProduct,
  isValidBarcode,
  mapOffProduct,
} from '../src/server/openFoodFacts.ts';

const SAMPLE_DICT = [
  {
    id: 1,
    canonicalName: 'maltodextrin',
    displayName: 'Maltodextrin',
    insCode: null,
    eNumber: null,
    explanation: 'A carbohydrate used as a thickener or filler.',
    category: 'Thickener & Filler',
    allergenTags: [],
    isAdditive: false,
    sourceName: 'Codex Alimentarius GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    verificationStatus: 'SOURCE_LINKED' as const,
    synonyms: ['maltodextrin'],
  },
  {
    id: 2,
    canonicalName: 'lecithin',
    displayName: 'Lecithin',
    insCode: 'INS 322',
    eNumber: 'E322',
    explanation: 'An emulsifier that helps ingredients mix.',
    category: 'Emulsifier',
    allergenTags: ['soy'],
    isAdditive: true,
    sourceName: 'Codex Alimentarius GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/additives/details.html?id=271',
    verificationStatus: 'SOURCE_LINKED' as const,
    synonyms: ['lecithin', 'ins 322', 'e322', 'soya lecithin'],
  },
  {
    id: 3,
    canonicalName: 'peanuts',
    displayName: 'Peanuts (Groundnuts)',
    insCode: null,
    eNumber: null,
    explanation: 'Legume nut used for crunch; major declared allergen.',
    category: 'Nut & Legume',
    allergenTags: ['peanut', 'peanuts', 'nuts'],
    isAdditive: false,
    sourceName: 'FSSAI Food Standards',
    sourceUrl: 'https://fssai.gov.in',
    verificationStatus: 'SOURCE_LINKED' as const,
    synonyms: ['peanut', 'peanuts', 'groundnut'],
  },
];

test('barcode validator accepts 8-14 digits and rejects invalid input', () => {
  assert.equal(isValidBarcode('8901058852414'), true);
  assert.equal(isValidBarcode('12345678'), true);
  assert.equal(isValidBarcode('1234'), false);
  assert.equal(isValidBarcode('89010-abc'), false);
});

test('Indian product filter accepts GS1 India 890 barcodes and rejects foreign products', () => {
  assert.equal(isIndianBarcode('8901030831690'), true); // Kissan Mixed Fruit Jam
  assert.equal(isIndianBarcode('8901207025365'), true); // Dabur Honey
  assert.equal(isIndianBarcode('8908010900230'), true); // Pintola Peanut Butter
  assert.equal(isIndianBarcode('3017620422003'), false); // Nutella (France)
  assert.equal(isIndianBarcode('5410126706970'), false); // Lotus Biscoff (Belgium)
  assert.equal(isIndianBarcode('4088600526010'), false); // EU/Germany
  assert.equal(isIndianBarcode('0030000169766'), false); // US Quaker
  assert.equal(isIndianProduct({ barcode: '8901063093522', countriesTags: ['en:india'] }), true);
  assert.equal(isIndianProduct({ barcode: '5410126706970', countriesTags: ['en:india'] }), true);
  assert.equal(isIndianProduct({ barcode: '8901063093522', countriesTags: ['en:france'] }), false);
  assert.equal(isIndianProduct({ barcode: '8901063093522', countriesTags: [] }), false);
});

test('tokenizer preserves parenthesised sub-ingredients in original order', () => {
  const tokens = tokenizeIngredientText(
    'Ingredients: Refined wheat flour, Edible vegetable oil (palm, sunflower), INS 322, Maltodextrin.',
  );
  assert.deepEqual(tokens, [
    'Refined wheat flour',
    'Edible vegetable oil (palm, sunflower)',
    'INS 322',
    'Maltodextrin',
  ]);
});

test('additive extractor recognises INS, E numbers, and bare Indian bracketed codes', () => {
  const codes = extractAdditiveCodes('Emulsifier (INS 322, E471)');
  assert.deepEqual(codes, ['ins 322', 'e471']);

  const fssaiCodes = extractAdditiveCodes('RAISING AGENTS [503(ii) & 500(ii)]');
  assert.deepEqual(fssaiCodes, ['ins 503(ii)', 'ins 500(ii)']);

  const emulsifiers = extractAdditiveCodes('EMULSIFIERS (322, 471, 472e)');
  assert.deepEqual(emulsifiers, ['ins 322', 'ins 471', 'ins 472e']);
});

test('ingredient decoder flags unknown items honestly without hallucinating', () => {
  const decoded = decodeIngredients('Maltodextrin, Emulsifier (INS 322), Mystery Extract X9', SAMPLE_DICT);
  assert.equal(decoded[0].displayName, 'Maltodextrin');
  assert.equal(decoded[0].confidence, 'HIGH');
  assert.equal(decoded[1].displayName, 'Lecithin');
  assert.equal(decoded[1].insCode, 'INS 322');
  assert.equal(decoded[2].isMatched, false);
  assert.equal(decoded[2].confidence, 'UNKNOWN');
  assert.equal(decoded[2].verificationStatus, 'UNKNOWN');
});

test('allergen engine produces exact 4-category table and handles simultaneous warnings', () => {
  const decoded = decodeIngredients('Peanuts, Maltodextrin, Lecithin', SAMPLE_DICT);
  const assessment = evaluateAllergenAssessment({
    profile: {
      allergens: [{ allergenName: 'peanuts', severity: 'strict' }],
      sensitivities: ['soy'],
      avoidedIngredients: ['sesame'],
      dietaryPreferences: [],
      notes: '',
      onboardingComplete: true,
    },
    rawIngredientsText: 'Peanuts, Maltodextrin, Lecithin',
    declaredAllergensText: 'Peanuts',
    precautionaryText: 'May contain traces of sesame',
    decodedIngredients: decoded,
    sourceName: 'Open Food Facts',
    productVerificationStatus: 'SOURCE_LINKED',
  });

  assert.equal(assessment.rows.length, 4);
  assert.deepEqual(
    assessment.rows.map((r) => r.label),
    ['Declared allergen', 'May contain', 'Possible concern', 'Insufficient information'],
  );
  assert.equal(assessment.rows[0].triggered, true); // Peanuts + soy lecithin
  assert.equal(assessment.rows[1].triggered, true); // May contain sesame
  assert.equal(assessment.rows[2].triggered, true); // Generic lecithin source unspecified
  assert.match(assessment.summaryLabel, /Conflict found: declared/i);
});

test('milk and nuts profile highlights both skimmed milk powder and hazelnuts', () => {
  const raw = 'Sugar, Palm oil, Hazelnuts (13%), Skimmed milk powder (8.7%), Fat-reduced cocoa, Emulsifier: soya lecithin';
  const decoded = decodeIngredients(raw, SAMPLE_DICT);
  const assessment = evaluateAllergenAssessment({
    profile: {
      allergens: [
        { allergenName: 'milk', severity: 'strict' },
        { allergenName: 'nuts', severity: 'strict' },
      ],
      sensitivities: [],
      avoidedIngredients: [],
      dietaryPreferences: [],
      notes: '',
      onboardingComplete: true,
    },
    rawIngredientsText: raw,
    declaredAllergensText: 'milk, nuts, soybeans',
    precautionaryText: null,
    decodedIngredients: decoded,
    sourceName: 'Open Food Facts',
    productVerificationStatus: 'SOURCE_LINKED',
  });

  const declared = assessment.rows[0];
  assert.equal(declared.triggered, true);
  assert.ok(declared.findings.some((f) => f.matchedRestriction === 'milk'));
  assert.ok(declared.findings.some((f) => f.matchedRestriction === 'nuts'));
  assert.ok(declared.findings.some((f) => /hazelnuts/i.test(f.term)));
  assert.ok(declared.findings.some((f) => /skimmed milk powder/i.test(f.term)));

  const mayContain = assessment.rows[1];
  assert.equal(mayContain.triggered, false);
  assert.equal(mayContain.statusKind, 'unavailable');
  assert.match(mayContain.dynamicSummary, /does not provide a separate precautionary statement/i);
});

test('non-conflicting profile receives dynamic product-specific clear summaries', () => {
  const raw = 'Sugar, Palm oil, Hazelnuts (13%), Skimmed milk powder (8.7%)';
  const decoded = decodeIngredients(raw, SAMPLE_DICT);
  const assessment = evaluateAllergenAssessment({
    profile: {
      allergens: [{ allergenName: 'gluten', severity: 'strict' }],
      sensitivities: [],
      avoidedIngredients: [],
      dietaryPreferences: [],
      notes: '',
      onboardingComplete: true,
    },
    rawIngredientsText: raw,
    declaredAllergensText: 'milk, nuts',
    precautionaryText: 'May contain sesame',
    decodedIngredients: decoded,
    sourceName: 'Open Food Facts',
    productVerificationStatus: 'SOURCE_LINKED',
  });

  assert.equal(assessment.rows[0].triggered, false);
  assert.equal(assessment.rows[0].statusKind, 'none');
  assert.match(assessment.rows[0].dynamicSummary, /No matching finding.*gluten/i);
  assert.equal(assessment.rows[1].triggered, false);
  assert.match(assessment.rows[1].dynamicSummary, /May contain sesame/i);
});

test('conflicting product claims are surfaced transparently', () => {
  const assessment = evaluateAllergenAssessment({
    profile: {
      allergens: [{ allergenName: 'milk', severity: 'strict' }],
      sensitivities: [],
      avoidedIngredients: [],
      dietaryPreferences: [],
      notes: '',
      onboardingComplete: true,
    },
    rawIngredientsText: 'Maltodextrin',
    declaredAllergensText: null,
    precautionaryText: null,
    decodedIngredients: decodeIngredients('Maltodextrin', SAMPLE_DICT),
    sourceName: 'Open Food Facts',
    productVerificationStatus: 'SOURCE_LINKED',
    conflictingClaims: ['Dairy-free claim'],
  });

  assert.equal(assessment.rows[2].statusKind, 'conflict');
  assert.match(assessment.rows[2].findings[0].term, /Conflicting information/i);
  assert.match(assessment.summaryLabel, /Conflicting information/i);
});

test('missing ingredient list triggers Insufficient information and never claims safety', () => {
  const assessment = evaluateAllergenAssessment({
    profile: {
      allergens: [{ allergenName: 'peanuts', severity: 'strict' }],
      sensitivities: [],
      avoidedIngredients: [],
      dietaryPreferences: [],
      notes: '',
      onboardingComplete: true,
    },
    rawIngredientsText: null,
    declaredAllergensText: null,
    precautionaryText: null,
    decodedIngredients: [],
    sourceName: 'Open Food Facts',
    productVerificationStatus: 'UNKNOWN',
  });

  assert.equal(assessment.rows[0].statusKind, 'unavailable');
  assert.equal(assessment.rows[3].triggered, true);
  assert.equal(assessment.rows[3].statusKind, 'unavailable');
  assert.match(assessment.summaryLabel, /Information unavailable/i);
});

test('raw-text safety sweep catches peanuts inside long unsplit OCR ingredient blobs', () => {
  const messyOcr =
    'Per Serve (30g) kcal 184 MKTD BY HINDUSTAN UNILEVER LTD MUMBAI 400099 MFG BY BONVILLE FOODS GUJARAT FSSAI 10018021003055 PEANUT BUTTER INGREDIENTS: ROASTED PEANUTS (91%) SUGAR HYDROGENATED RAPESEED OIL IODISED SALT CONTAIN PEANUTS';
  const assessment = evaluateAllergenAssessment({
    profile: {
      allergens: [{ allergenName: 'nuts', severity: 'strict' }],
      sensitivities: [],
      avoidedIngredients: [],
      dietaryPreferences: [],
      notes: '',
      onboardingComplete: true,
    },
    productName: 'Peanut Butter Crunchy',
    rawIngredientsText: messyOcr,
    declaredAllergensText: null,
    precautionaryText: null,
    decodedIngredients: decodeIngredients(messyOcr, SAMPLE_DICT),
    sourceName: 'Open Food Facts India',
    productVerificationStatus: 'SOURCE_LINKED',
  });

  assert.equal(assessment.rows[0].triggered, true);
  assert.ok(assessment.rows[0].findings.some((f) => f.matchedRestriction === 'nuts'));
});

test('Open Food Facts keeps explicit allergen declarations separate from ingredient inference', () => {
  const mapped = mapOffProduct({
    code: '3017620422003',
    product_name: 'Example spread',
    allergens: 'en:milk,en:nuts,en:soybeans',
    allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans'],
    allergens_from_ingredients: 'en:nuts, hazelnuts',
  });
  assert.ok(mapped);
  assert.match(mapped.declaredAllergensText ?? '', /milk/i);
  assert.match(mapped.declaredAllergensText ?? '', /soybeans/i);
  assert.doesNotMatch(mapped.declaredAllergensText ?? '', /hazelnuts/i);
});

test('Open Food Facts mapper keeps missing nutrition values as null', () => {
  const mapped = mapOffProduct({
    code: '8901058852414',
    product_name: 'Test Biscuit',
    nutriments: {
      carbohydrates_100g: 68.5,
      proteins_100g: 7.2,
      // fat intentionally missing
    },
  });
  assert.ok(mapped);
  assert.equal(mapped.nutrition?.basis, 'per_100g');
  assert.equal(mapped.nutrition?.carbohydratesG, 68.5);
  assert.equal(mapped.nutrition?.totalFatG, null);
  assert.equal(mapped.nutrition?.sodiumMg, null);
});
