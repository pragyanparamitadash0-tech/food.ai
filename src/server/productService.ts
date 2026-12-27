import { and, desc, eq, ilike, inArray, isNull, like, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  brands,
  communityCorrections,
  communityReviews,
  correctionHelpfulVotes,
  dataSources,
  dietaryProfiles,
  productAllergenStatements,
  productClaims,
  productIngredients,
  productNutrition,
  products,
  reviewHelpfulVotes,
  supplyChainRecords,
  userAllergens,
  userAvoidedIngredients,
  userDietaryPreferences,
  users,
  userSensitivities,
  verificationEvents,
} from '../db/schema.ts';
import {
  decodeIngredients,
  evaluateAllergenAssessment,
  getSourceIdByCode,
  loadIngredientDictionary,
} from './ingredientEngine.ts';
import {
  fetchProductByBarcodeFromOff,
  isIndianBarcode,
  isValidBarcode,
  searchProductsByCategoryFromOff,
  searchProductsFromOff,
  type NormalizedOffProduct,
} from './openFoodFacts.ts';
import { ensureReferenceDataSeeded } from './seedData.ts';
import type {
  AlternativeRecommendation,
  CriticStats,
  DietaryProfileData,
  ProductReport,
  ProductSummary,
  ThemeOption,
  UserAccount,
  VerificationStatus,
} from '../types/foodscan.ts';

export async function getOrCreateUserAccount(
  uid: string,
  email: string,
  displayName?: string,
): Promise<UserAccount> {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const u = existing[0];
      const nextEmail = email || u.email;
      if (nextEmail !== u.email) {
        const updated = await db
          .update(users)
          .set({ email: nextEmail, updatedAt: new Date() })
          .where(eq(users.id, u.id))
          .returning();
        return serializeUser(updated[0]);
      }
      return serializeUser(u);
    }

    const fallbackName = displayName?.trim() || email.split('@')[0] || 'Food Explorer';
    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: fallbackName,
        criticTitle: 'The Ingredient Investigator',
        themePreference: 'floating_crumbs',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    await db
      .insert(dietaryProfiles)
      .values({ userId: inserted[0].id, notes: '', onboardingComplete: false })
      .onConflictDoNothing();

    return serializeUser(inserted[0]);
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Could not load account information right now.', { cause: error });
  }
}

export async function getUserByUid(uid: string): Promise<UserAccount | null> {
  const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  return rows[0] ? serializeUser(rows[0]) : null;
}

function serializeUser(u: typeof users.$inferSelect): UserAccount {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    criticTitle: u.criticTitle,
    themePreference: (u.themePreference === 'starlit_gazing'
      ? 'starlit_gazing'
      : 'floating_crumbs') as ThemeOption,
    createdAt: u.createdAt.toISOString(),
  };
}

export async function getUserDietaryProfile(userId: number): Promise<DietaryProfileData> {
  try {
    const [profileRows, allergens, sensitivities, avoided, prefs] = await Promise.all([
      db.select().from(dietaryProfiles).where(eq(dietaryProfiles.userId, userId)).limit(1),
      db.select().from(userAllergens).where(eq(userAllergens.userId, userId)),
      db.select().from(userSensitivities).where(eq(userSensitivities.userId, userId)),
      db.select().from(userAvoidedIngredients).where(eq(userAvoidedIngredients.userId, userId)),
      db.select().from(userDietaryPreferences).where(eq(userDietaryPreferences.userId, userId)),
    ]);

    return {
      allergens: allergens.map((a) => ({
        id: a.id,
        allergenName: a.allergenName,
        severity: a.severity === 'caution' ? 'caution' : 'strict',
      })),
      sensitivities: sensitivities.map((s) => s.sensitivityName),
      avoidedIngredients: avoided.map((i) => i.ingredientName),
      dietaryPreferences: prefs.map((p) => p.preferenceName),
      notes: profileRows[0]?.notes ?? '',
      onboardingComplete: profileRows[0]?.onboardingComplete ?? false,
      updatedAt: profileRows[0]?.updatedAt?.toISOString(),
    };
  } catch (error) {
    console.error('Failed to load dietary profile:', error);
    throw new Error('Could not load dietary profile.', { cause: error });
  }
}

export async function saveUserDietaryProfile(
  userId: number,
  data: {
    allergens: { allergenName: string; severity?: 'strict' | 'caution' }[];
    sensitivities: string[];
    avoidedIngredients: string[];
    dietaryPreferences: string[];
    notes: string;
    onboardingComplete?: boolean;
  },
): Promise<DietaryProfileData> {
  try {
    await db
      .insert(dietaryProfiles)
      .values({
        userId,
        notes: data.notes.slice(0, 1000),
        onboardingComplete: data.onboardingComplete ?? true,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: dietaryProfiles.userId,
        set: {
          notes: data.notes.slice(0, 1000),
          onboardingComplete: data.onboardingComplete ?? true,
          updatedAt: new Date(),
        },
      });

    // Replace user-scoped collections atomically per userId
    await Promise.all([
      db.delete(userAllergens).where(eq(userAllergens.userId, userId)),
      db.delete(userSensitivities).where(eq(userSensitivities.userId, userId)),
      db.delete(userAvoidedIngredients).where(eq(userAvoidedIngredients.userId, userId)),
      db.delete(userDietaryPreferences).where(eq(userDietaryPreferences.userId, userId)),
    ]);

    const cleanList = (arr: string[]) =>
      Array.from(
        new Set(arr.map((s) => s.trim()).filter((s) => s.length > 0 && s.length <= 80)),
      );

    const uniqueAllergens = new Map<string, 'strict' | 'caution'>();
    for (const a of data.allergens) {
      const name = a.allergenName.trim();
      if (name && name.length <= 80) {
        uniqueAllergens.set(name.toLowerCase(), a.severity === 'caution' ? 'caution' : 'strict');
      }
    }

    if (uniqueAllergens.size > 0) {
      await db.insert(userAllergens).values(
        Array.from(uniqueAllergens.entries()).map(([allergenName, severity]) => ({
          userId,
          allergenName,
          severity,
        })),
      );
    }

    const cleanSens = cleanList(data.sensitivities);
    if (cleanSens.length > 0) {
      await db.insert(userSensitivities).values(
        cleanSens.map((sensitivityName) => ({ userId, sensitivityName })),
      );
    }

    const cleanAvoid = cleanList(data.avoidedIngredients);
    if (cleanAvoid.length > 0) {
      await db.insert(userAvoidedIngredients).values(
        cleanAvoid.map((ingredientName) => ({ userId, ingredientName })),
      );
    }

    const cleanPrefs = cleanList(data.dietaryPreferences);
    if (cleanPrefs.length > 0) {
      await db.insert(userDietaryPreferences).values(
        cleanPrefs.map((preferenceName) => ({ userId, preferenceName })),
      );
    }

    return getUserDietaryProfile(userId);
  } catch (error) {
    console.error('Failed to save dietary profile:', error);
    throw new Error('Could not save dietary profile.', { cause: error });
  }
}

async function getOrCreateBrandId(brandName: string | null): Promise<number | null> {
  if (!brandName || !brandName.trim()) return null;
  const clean = brandName.trim().slice(0, 120);
  const existing = await db.select().from(brands).where(ilike(brands.name, clean)).limit(1);
  if (existing.length > 0) return existing[0].id;
  const inserted = await db
    .insert(brands)
    .values({ name: clean })
    .onConflictDoNothing()
    .returning();
  if (inserted.length > 0) return inserted[0].id;
  const retry = await db.select().from(brands).where(eq(brands.name, clean)).limit(1);
  return retry[0]?.id ?? null;
}

export async function upsertProductFromNormalized(
  item: NormalizedOffProduct,
  sourceCode: 'OPEN_FOOD_FACTS' | 'USER_OCR' | 'MANUAL_ENTRY' = 'OPEN_FOOD_FACTS',
  actorUserId?: number,
): Promise<number> {
  await ensureReferenceDataSeeded();
  const sourceId = await getSourceIdByCode(sourceCode);
  const brandId = await getOrCreateBrandId(item.brand);

  const hasText = Boolean(item.rawIngredientsText && item.rawIngredientsText.trim());
  const status: VerificationStatus =
    sourceCode === 'OPEN_FOOD_FACTS'
      ? hasText
        ? 'SOURCE_LINKED'
        : 'UNKNOWN'
      : 'UNVERIFIED';

  const existing = item.barcode
    ? await db.select().from(products).where(eq(products.barcode, item.barcode)).limit(1)
    : [];

  let productId: number;
  if (existing.length > 0) {
    productId = existing[0].id;
    await db
      .update(products)
      .set({
        name: item.name,
        brandId,
        imageUrl: item.imageUrl ?? existing[0].imageUrl,
        categories: item.categories || existing[0].categories,
        quantity: item.quantity ?? existing[0].quantity,
        servingSize: item.servingSize ?? existing[0].servingSize,
        rawIngredientsText: item.rawIngredientsText ?? existing[0].rawIngredientsText,
        declaredAllergensText: item.declaredAllergensText ?? existing[0].declaredAllergensText,
        precautionaryText: item.precautionaryText ?? existing[0].precautionaryText,
        sourceUrl: item.sourceUrl || existing[0].sourceUrl,
        lastFetchedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(products.id, productId));
  } else {
    const inserted = await db
      .insert(products)
      .values({
        barcode: item.barcode || null,
        name: item.name,
        brandId,
        imageUrl: item.imageUrl,
        categories: item.categories,
        quantity: item.quantity,
        servingSize: item.servingSize,
        rawIngredientsText: item.rawIngredientsText,
        declaredAllergensText: item.declaredAllergensText,
        precautionaryText: item.precautionaryText,
        verificationStatus: status,
        sourceId,
        sourceUrl: item.sourceUrl || null,
        externalId: item.externalId || null,
        lastFetchedAt: new Date(),
      })
      .returning();
    productId = inserted[0].id;

    await db.insert(verificationEvents).values({
      productId,
      eventType: sourceCode === 'USER_OCR' ? 'OCR_INGESTED' : 'FETCHED',
      previousStatus: null,
      newStatus: status,
      summary:
        sourceCode === 'OPEN_FOOD_FACTS'
          ? `Retrieved product record from Open Food Facts (${item.barcode}). Marked ${status} pending independent verification.`
          : sourceCode === 'USER_OCR'
            ? 'Created from user-reviewed back-of-pack label scan (OCR). Requires verification.'
            : 'Created from manual label entry.',
      actorUserId: actorUserId ?? null,
      sourceId,
    });

    // Record honest supply-chain traceability foundation without fabricating origin data
    await db.insert(supplyChainRecords).values([
      {
        productId,
        stage: 'ORIGIN',
        status: 'UNKNOWN',
        details: 'No verified farm or raw-material origin records supplied by source.',
      },
      {
        productId,
        stage: 'PROCESSING',
        status: 'UNKNOWN',
        details: 'Manufacturing facility and line-sharing details unavailable from source.',
      },
      {
        productId,
        stage: 'PACKAGING',
        status: sourceCode === 'USER_OCR' ? 'UNVERIFIED' : 'SOURCE_LINKED',
        details:
          sourceCode === 'USER_OCR'
            ? 'Derived from photographed back-of-pack label text reviewed by contributor.'
            : 'Label details linked from external database record.',
        sourceUrl: item.sourceUrl || null,
      },
    ]);
  }

  // Upsert nutrition (preserve NULLs!)
  if (item.nutrition) {
    await db
      .insert(productNutrition)
      .values({
        productId,
        basis: item.nutrition.basis,
        energyKcal: item.nutrition.energyKcal,
        carbohydratesG: item.nutrition.carbohydratesG,
        proteinG: item.nutrition.proteinG,
        totalFatG: item.nutrition.totalFatG,
        saturatedFatG: item.nutrition.saturatedFatG,
        sugarG: item.nutrition.sugarG,
        fiberG: item.nutrition.fiberG,
        sodiumMg: item.nutrition.sodiumMg,
        saltG: item.nutrition.saltG,
        sourceUrl: item.sourceUrl || null,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: productNutrition.productId,
        set: {
          basis: item.nutrition.basis,
          energyKcal: item.nutrition.energyKcal,
          carbohydratesG: item.nutrition.carbohydratesG,
          proteinG: item.nutrition.proteinG,
          totalFatG: item.nutrition.totalFatG,
          saturatedFatG: item.nutrition.saturatedFatG,
          sugarG: item.nutrition.sugarG,
          fiberG: item.nutrition.fiberG,
          sodiumMg: item.nutrition.sodiumMg,
          saltG: item.nutrition.saltG,
          sourceUrl: item.sourceUrl || null,
          updatedAt: new Date(),
        },
      });
  }

  // Parse and persist product ingredients in original order
  if (item.rawIngredientsText && item.rawIngredientsText.trim()) {
    const dictionary = await loadIngredientDictionary();
    const decoded = decodeIngredients(item.rawIngredientsText, dictionary);
    await db.delete(productIngredients).where(eq(productIngredients.productId, productId));
    if (decoded.length > 0) {
      await db.insert(productIngredients).values(
        decoded.map((d) => ({
          productId,
          ingredientId: d.id ?? null,
          originalText: d.originalText,
          position: d.position,
          confidence: d.confidence,
          isMatched: d.isMatched,
        })),
      );
    }
  }

  // Persist explicit allergen statements
  await db
    .delete(productAllergenStatements)
    .where(eq(productAllergenStatements.productId, productId));
  if (item.declaredAllergensText && item.declaredAllergensText.trim()) {
    const parts = item.declaredAllergensText
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      await db.insert(productAllergenStatements).values({
        productId,
        statementType: 'DECLARED',
        allergenKey: part.toLowerCase(),
        evidenceText: item.declaredAllergensText,
        sourceId,
        verificationStatus: status,
      });
    }
  }
  if (item.precautionaryText && item.precautionaryText.trim()) {
    const parts = item.precautionaryText
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      await db.insert(productAllergenStatements).values({
        productId,
        statementType: 'MAY_CONTAIN',
        allergenKey: part.toLowerCase(),
        evidenceText: item.precautionaryText,
        sourceId,
        verificationStatus: status,
      });
    }
  }

  // Persist product claims as UNVERIFIED by default
  if (item.claims && item.claims.length > 0) {
    const existingClaims = await db
      .select()
      .from(productClaims)
      .where(eq(productClaims.productId, productId));
    if (existingClaims.length === 0) {
      await db.insert(productClaims).values(
        item.claims.slice(0, 6).map((claimText) => ({
          productId,
          claimText,
          verificationStatus: 'UNVERIFIED',
          evidenceSummary: 'Listed on label/source metadata; independent certification not verified.',
          sourceUrl: item.sourceUrl || null,
        })),
      );
    }
  }

  return productId;
}

export async function lookupBarcode(
  barcode: string,
  actorUserId?: number,
): Promise<{ productId: number | null; source: 'internal' | 'open_food_facts' | 'not_found'; error?: string }> {
  const clean = barcode.trim();
  if (!isValidBarcode(clean)) {
    return { productId: null, source: 'not_found', error: 'Barcode must contain 8 to 14 digits.' };
  }

  const local = await db.select().from(products).where(eq(products.barcode, clean)).limit(1);
  if (local.length > 0) {
    return { productId: local[0].id, source: 'internal' };
  }

  const offResult = await fetchProductByBarcodeFromOff(clean);
  if (offResult.error) {
    return { productId: null, source: 'not_found', error: offResult.error };
  }
  if (!offResult.product) {
    return { productId: null, source: 'not_found' };
  }

  const productId = await upsertProductFromNormalized(
    offResult.product,
    'OPEN_FOOD_FACTS',
    actorUserId,
  );
  return { productId, source: 'open_food_facts' };
}

export async function buildProductSummaries(
  rows: (typeof products.$inferSelect)[],
): Promise<ProductSummary[]> {
  if (rows.length === 0) return [];
  const [allBrands, allSources, reviewAggs, nutRows] = await Promise.all([
    db.select().from(brands),
    db.select().from(dataSources),
    db
      .select({
        productId: communityReviews.productId,
        avg: sql<number>`avg(${communityReviews.rating})::float`,
        count: sql<number>`count(*)::int`,
      })
      .from(communityReviews)
      .groupBy(communityReviews.productId),
    db.select({ productId: productNutrition.productId }).from(productNutrition),
  ]);

  const brandMap = new Map(allBrands.map((b) => [b.id, b.name]));
  const sourceMap = new Map(allSources.map((s) => [s.id, s]));
  const ratingMap = new Map(reviewAggs.map((r) => [r.productId, r]));
  const nutSet = new Set(nutRows.map((n) => n.productId));

  return rows.map((p) => {
    const src = p.sourceId ? sourceMap.get(p.sourceId) : undefined;
    const rat = ratingMap.get(p.id);
    return {
      id: p.id,
      barcode: p.barcode,
      name: p.name,
      brandName: p.brandId ? brandMap.get(p.brandId) ?? null : null,
      imageUrl: p.imageUrl,
      categories: p.categories,
      quantity: p.quantity,
      servingSize: p.servingSize,
      verificationStatus: (p.verificationStatus as VerificationStatus) || 'UNKNOWN',
      sourceCode: src?.code ?? null,
      sourceName: src?.name ?? null,
      sourceUrl: p.sourceUrl,
      lastFetchedAt: p.lastFetchedAt ? p.lastFetchedAt.toISOString() : null,
      averageRating: rat && rat.count > 0 ? Math.round(rat.avg * 10) / 10 : null,
      reviewCount: rat?.count ?? 0,
      hasIngredients: Boolean(p.rawIngredientsText && p.rawIngredientsText.trim()),
      hasNutrition: nutSet.has(p.id),
    };
  });
}

export async function searchLocalProducts(query: string): Promise<ProductSummary[]> {
  const q = query.trim();
  const indianFilter = or(like(products.barcode, '890%'), isNull(products.barcode));
  const rows = q
    ? await db
        .select()
        .from(products)
        .where(
          and(
            indianFilter,
            or(
              ilike(products.name, `%${q}%`),
              ilike(products.barcode, `%${q}%`),
              ilike(products.categories, `%${q}%`),
            ),
          ),
        )
        .orderBy(desc(products.updatedAt))
        .limit(24)
    : await db
        .select()
        .from(products)
        .where(indianFilter)
        .orderBy(desc(products.updatedAt))
        .limit(24);
  return buildProductSummaries(rows);
}

const STOP_WORDS = new Set([
  'with',
  'from',
  'food',
  'foods',
  'product',
  'products',
  'pack',
  'based',
  'style',
  'flavor',
  'flavour',
  'taste',
  'free',
  'made',
  'brand',
  'classic',
  'original',
  'premium',
  'natural',
  'fresh',
  'sweet',
  'snacks',
  'desserts',
  'grocery',
  'groceries',
  'plant',
  'confectionary',
  'confectionery',
]);

function deriveAlternativePlan(targetProduct: typeof products.$inferSelect): {
  categoryTags: string[];
  queries: string[];
} {
  const text = `${targetProduct.categories || ''} ${targetProduct.name || ''}`.toLowerCase();

  if (/\b(spreads?|hazelnuts?|cocoa.*spreads?|chocolate.*spreads?|nut butters?|peanut butters?|jams?|honeys?)\b/.test(text)) {
    return {
      categoryTags: ['jams', 'chocolate-spreads', 'honey', 'peanut-butters'],
      queries: ['kissan jam', 'pintola peanut butter', 'dabur honey'],
    };
  }
  if (/\b(biscuits?|cookies?|crackers?|wafers?|rusks?)\b/.test(text)) {
    return {
      categoryTags: ['biscuits', 'wafers'],
      queries: ['britannia biscuit', 'parle biscuit'],
    };
  }
  if (/\b(butters?|ghee|margarines?|dairy spreads?)\b/.test(text)) {
    return {
      categoryTags: ['margarines', 'plant-based-spreads'],
      queries: ['nutralite spread', 'peanut butter'],
    };
  }
  if (/\b(noodles?|ramen|pastas?|vermicelli|spaghetti|macaroni)\b/.test(text)) {
    return {
      categoryTags: ['noodles', 'pastas'],
      queries: ['saffola noodles', 'millet noodles'],
    };
  }
  if (/\b(chips?|crisps?|namkeen|bhujia|mixture|popcorn|pretzels?|puffs?)\b/.test(text)) {
    return {
      categoryTags: ['namkeen', 'popcorn', 'wafers'],
      queries: ['haldiram snacks', 'balaji wafers'],
    };
  }
  if (/\b(cereals?|muesli|granola|cornflakes|oats?|porridge)\b/.test(text)) {
    return {
      categoryTags: ['oats', 'breakfast-cereals'],
      queries: ['saffola oats', 'yoga bar muesli'],
    };
  }
  if (/\b(chocolate|cocoa bar|candy|confection)\b/.test(text)) {
    return {
      categoryTags: ['dark-chocolates'],
      queries: ['dark chocolate 70 cocoa'],
    };
  }
  if (/\b(milk|yogurt|curd|yoghurt|lassi|shake|smoothie)\b/.test(text)) {
    return {
      categoryTags: ['oat-drinks', 'soy-drinks'],
      queries: ['oat milk unsweetened', 'soy milk unsweetened'],
    };
  }
  if (/\b(bread|bun|loaf|toast|bagel|wrap|roti)\b/.test(text)) {
    return {
      categoryTags: ['breads', 'sourdough-breads'],
      queries: ['sourdough bread', 'gluten free bread'],
    };
  }
  if (/\b(sauce|ketchup|mayo|mayonnaise|dip|dressing|chutney)\b/.test(text)) {
    return {
      categoryTags: ['tomato-ketchup', 'hummus'],
      queries: ['tomato ketchup', 'hummus'],
    };
  }

  const segments = (targetProduct.categories || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 4 && !STOP_WORDS.has(s));
  if (segments.length > 0) {
    return {
      categoryTags: segments.slice(-1).map((s) => s.replace(/\s+/g, '-')),
      queries: segments.slice(-2),
    };
  }
  const nameWords = (targetProduct.name || '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  return {
    categoryTags: [],
    queries: nameWords.length > 0 ? [nameWords.slice(0, 2).join(' ')] : ['rolled oats'],
  };
}

function getCategoryKeywords(categories: string, name: string): Set<string> {
  return new Set(
    `${categories || ''} ${name || ''}`
      .toLowerCase()
      .split(/[,/\s\-]+/)
      .filter((w) => w.length > 3 && !STOP_WORDS.has(w)),
  );
}

function isSameCategory(
  targetWords: Set<string>,
  targetText: string,
  candidateCategories: string,
  candidateName: string,
): boolean {
  const candText = `${candidateCategories || ''} ${candidateName || ''}`.toLowerCase();
  const groupPairs: RegExp[] = [
    /\b(spreads?|jams?|butters?|margarines?|preserves?|marmalades?|creams?|pastes?|honeys?)\b/,
    /\b(biscuits?|cookies?|crackers?|wafers?|rusks?|cakes?)\b/,
    /\b(noodles?|ramen|pastas?|vermicelli|spaghetti)\b/,
    /\b(cereals?|muesli|granola|oats?|cornflakes?)\b/,
    /\b(chips?|crisps?|popcorn|puffs?|snacks?|makhana|namkeen|wafers?)\b/,
    /\b(chocolates?|cocoa|candy|candies)\b/,
    /\b(milk|yogurts?|yoghurts?|drinks?|beverages?)\b/,
    /\b(breads?|buns?|loafs?|loaves|toast|wraps?)\b/,
    /\b(sauces?|ketchups?|mayo|dips?|dressings?|chutneys?|hummus)\b/,
  ];
  for (const re of groupPairs) {
    if (re.test(targetText) && re.test(candText)) return true;
  }

  for (const w of candidateCategories
    .toLowerCase()
    .split(/[,/\s\-]+/)
    .filter((x) => x.length > 3 && !STOP_WORDS.has(x))) {
    if (targetWords.has(w)) return true;
  }
  return false;
}

function scoreAlternativeCandidate(params: {
  summary: ProductSummary;
  rawIngredientsText: string | null;
  declaredAllergensText: string | null;
  precautionaryText: string | null;
  profile: DietaryProfileData | null;
  dictionary: Awaited<ReturnType<typeof loadIngredientDictionary>>;
  targetWords: Set<string>;
  targetText: string;
}): AlternativeRecommendation | null {
  const {
    summary,
    rawIngredientsText,
    declaredAllergensText,
    precautionaryText,
    profile,
    dictionary,
    targetWords,
    targetText,
  } = params;

  // Strictly Indian brands & GS1 India (890...) alternatives only
  if (!isIndianBarcode(summary.barcode)) {
    return null;
  }

  const decoded = decodeIngredients(rawIngredientsText, dictionary);
  const assessment = evaluateAllergenAssessment({
    profile,
    productName: summary.name,
    rawIngredientsText,
    declaredAllergensText,
    precautionaryText,
    decodedIngredients: decoded,
    sourceName: summary.sourceName ?? 'Open Food Facts India',
    productVerificationStatus: summary.verificationStatus,
  });

  const hasDeclaredConflict =
    assessment.hasProfile &&
    Boolean(assessment.rows.find((r) => r.key === 'declared_allergen')?.triggered);
  const hasMayContain =
    assessment.hasProfile &&
    Boolean(assessment.rows.find((r) => r.key === 'may_contain')?.triggered);
  const hasConcern = Boolean(assessment.rows.find((r) => r.key === 'possible_concern')?.triggered);
  const unknownCount = decoded.filter((d) => !d.isMatched).length;

  // Strictly exclude confirmed declared-allergen conflicts for restricted profiles
  if (hasDeclaredConflict) return null;

  const categoryMatch = isSameCategory(
    targetWords,
    targetText,
    summary.categories,
    summary.name,
  );
  const hasIngredients = Boolean(rawIngredientsText && rawIngredientsText.trim());
  const sourceLabel = summary.sourceName ?? 'Open Food Facts';

  let tier: 1 | 2 | 3 = 3;
  let compatibilityStatus: AlternativeRecommendation['compatibilityStatus'] =
    'INSUFFICIENT_EVIDENCE';
  let compatibilityLabel = 'Incomplete evidence';
  let reason = 'Potential alternative with incomplete ingredient evidence.';
  let evidenceNote = `${sourceLabel} · ${summary.verificationStatus}`;
  let caveat: string | null = 'Cannot be treated as allergen-safe until label details are confirmed.';

  if (hasIngredients && !hasMayContain && !hasConcern && summary.verificationStatus !== 'UNKNOWN') {
    if (categoryMatch && unknownCount <= 3) {
      tier = 1;
      compatibilityStatus = 'COMPATIBLE_IN_DATA';
      compatibilityLabel = assessment.hasProfile
        ? 'No restriction match in available data'
        : 'Strong ingredient transparency';
      reason = assessment.hasProfile
        ? 'Closest category match with ingredients listed and no matching declared or precautionary restrictions.'
        : 'Same category with linked ingredient list and clear label source.';
      evidenceNote = `${sourceLabel} · ${summary.verificationStatus} · ${decoded.length} ingredients parsed`;
      caveat =
        unknownCount > 0
          ? `${unknownCount} unmapped ingredient term${unknownCount === 1 ? '' : 's'} — confirm on physical pack.`
          : null;
    } else {
      tier = 2;
      compatibilityStatus = 'COMPATIBLE_IN_DATA';
      compatibilityLabel = 'Compatible with trade-offs';
      reason = !categoryMatch
        ? 'No restriction match in available data, though from a broader food category.'
        : `No restriction match in available data; ${unknownCount} unmapped ingredient terms require a quick label check.`;
      evidenceNote = `${sourceLabel} · ${summary.verificationStatus} · ${unknownCount} unmapped`;
      caveat = !categoryMatch
        ? 'Different sub-category than target product.'
        : 'Review unmapped terms on the actual label.';
    }
  } else if (hasIngredients && (hasMayContain || hasConcern)) {
    // A relevant precautionary warning or possible restriction is an Explore-only candidate,
    // never a Good Option. Ratings and category similarity must not override this warning.
    tier = 3;
    compatibilityStatus = 'POSSIBLE_CONCERN';
    compatibilityLabel = hasMayContain ? 'Precautionary warning disclosed' : 'Needs verification';
    reason = hasMayContain
      ? `No declared conflict, but label states a relevant precautionary notice (${precautionaryText}).`
      : 'No declared conflict, but contains an ingredient needing verification against your profile.';
    evidenceNote = `${sourceLabel} · ${summary.verificationStatus}`;
    caveat = 'Always verify directly on physical packaging before consuming.';
  } else {
    tier = 3;
    compatibilityStatus = 'INSUFFICIENT_EVIDENCE';
    compatibilityLabel = 'Unverified / incomplete evidence';
    reason = !hasIngredients
      ? 'No ingredient list recorded yet — listed as an option to inspect, not as a verified match.'
      : 'Record verification status is incomplete; confirm ingredients directly on the pack.';
    evidenceNote = `${sourceLabel} · ${summary.verificationStatus}`;
    caveat = 'Not marked safe due to insufficient evidence.';
  }

  return {
    product: summary,
    tier,
    compatibilityStatus,
    compatibilityLabel,
    reason,
    evidenceNote,
    caveat,
  };
}

export async function computeAlternativesForProduct(
  targetProduct: typeof products.$inferSelect,
  profile: DietaryProfileData | null,
  options?: { allowLiveFetch?: boolean },
): Promise<AlternativeRecommendation[]> {
  const allowLiveFetch = options?.allowLiveFetch !== false;
  const dictionary = await loadIngredientDictionary();
  const targetText = `${targetProduct.categories || ''} ${targetProduct.name || ''}`.toLowerCase();
  const targetWords = getCategoryKeywords(targetProduct.categories, targetProduct.name);

  // 1. Evaluate local PostgreSQL candidates first
  const localRows = await db
    .select()
    .from(products)
    .where(ne(products.id, targetProduct.id))
    .orderBy(desc(products.updatedAt))
    .limit(40);

  const localSummaries = await buildProductSummaries(localRows);
  const rankedByBarcode = new Map<string, AlternativeRecommendation>();
  const ranked: AlternativeRecommendation[] = [];

  for (let i = 0; i < localRows.length; i++) {
    const c = localRows[i];
    const scored = scoreAlternativeCandidate({
      summary: localSummaries[i],
      rawIngredientsText: c.rawIngredientsText,
      declaredAllergensText: c.declaredAllergensText,
      precautionaryText: c.precautionaryText,
      profile,
      dictionary,
      targetWords,
      targetText,
    });
    if (scored) {
      ranked.push(scored);
      if (c.barcode) rankedByBarcode.set(c.barcode, scored);
    }
  }

  const countTier1 = () => ranked.filter((r) => r.tier === 1).length;
  const countTier2 = () => ranked.filter((r) => r.tier === 2).length;

  // 2. Dynamically fetch real category alternatives from Open Food Facts when local matches are sparse
  if (allowLiveFetch && (countTier1() < 2 || countTier1() + countTier2() < 4)) {
    const plan = deriveAlternativePlan(targetProduct);
    const seenBarcodes = new Set<string>(
      localRows.map((r) => r.barcode).filter((b): b is string => Boolean(b)),
    );
    if (targetProduct.barcode) seenBarcodes.add(targetProduct.barcode);

    const externalCandidates: NormalizedOffProduct[] = [];
    const addUnique = (items: NormalizedOffProduct[]) => {
      for (const p of items) {
        if (!p.barcode || seenBarcodes.has(p.barcode)) continue;
        if (!p.name || p.name.length < 3) continue;
        seenBarcodes.add(p.barcode);
        externalCandidates.push(p);
      }
    };

    // Prefer fast, reliable /api/v2/search by category tag restricted strictly to India
    for (const tag of plan.categoryTags.slice(0, 3)) {
      const res = await searchProductsByCategoryFromOff(tag, 12, { indiaOnly: true });
      addUnique(res.products);
      if (externalCandidates.length >= 16) break;
    }

    // Fallback to India-filtered text search if category tags returned few candidates
    if (externalCandidates.length < 6) {
      for (const q of plan.queries.slice(0, 2)) {
        const res = await searchProductsFromOff(q, 10, { indiaOnly: true });
        addUnique(res.products);
        if (externalCandidates.length >= 16) break;
      }
    }

    // Score external candidates strictly against user profile BEFORE persisting
    const promising: { item: NormalizedOffProduct; tier: 1 | 2 | 3; hasImage: number; hasIng: number }[] = [];
    for (const item of externalCandidates) {
      const hasIng = Boolean(item.rawIngredientsText && item.rawIngredientsText.trim());
      const tempSummary: ProductSummary = {
        id: 0,
        barcode: item.barcode,
        name: item.name,
        brandName: item.brand,
        imageUrl: item.imageUrl,
        categories: item.categories,
        quantity: item.quantity,
        servingSize: item.servingSize,
        verificationStatus: hasIng ? 'SOURCE_LINKED' : 'UNKNOWN',
        sourceCode: 'OPEN_FOOD_FACTS',
        sourceName: 'Open Food Facts',
        sourceUrl: item.sourceUrl,
        lastFetchedAt: null,
        averageRating: null,
        reviewCount: 0,
        hasIngredients: hasIng,
        hasNutrition: Boolean(item.nutrition),
      };
      const scored = scoreAlternativeCandidate({
        summary: tempSummary,
        rawIngredientsText: item.rawIngredientsText,
        declaredAllergensText: item.declaredAllergensText,
        precautionaryText: item.precautionaryText,
        profile,
        dictionary,
        targetWords,
        targetText,
      });
      if (scored) {
        promising.push({
          item,
          tier: scored.tier,
          hasImage: item.imageUrl ? 1 : 0,
          hasIng: hasIng ? 1 : 0,
        });
      }
    }

    promising.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (b.hasIng !== a.hasIng) return b.hasIng - a.hasIng;
      return b.hasImage - a.hasImage;
    });

    // Pick balanced real set across tiers (up to 7 persisted candidates)
    const selected: NormalizedOffProduct[] = [];
    const pick = (t: 1 | 2 | 3, max: number) => {
      for (const p of promising) {
        if (p.tier === t && selected.length < 7 && selected.filter((s) => s.barcode === p.item.barcode).length === 0) {
          if (selected.length < max || promising.length <= 7) selected.push(p.item);
        }
      }
    };
    pick(1, 3);
    pick(2, 6);
    pick(3, 7);

    // Fallback fill if tier 1/2 had fewer
    for (const p of promising) {
      if (selected.length >= 7) break;
      if (!selected.some((s) => s.barcode === p.item.barcode)) {
        selected.push(p.item);
      }
    }

    if (selected.length > 0) {
      const persistedIds: number[] = [];
      for (const item of selected) {
        try {
          const pid = await upsertProductFromNormalized(item, 'OPEN_FOOD_FACTS');
          persistedIds.push(pid);
        } catch (err) {
          console.error('Failed to persist alternative candidate:', item.barcode, err);
        }
      }

      if (persistedIds.length > 0) {
        const freshRows = await db
          .select()
          .from(products)
          .where(inArray(products.id, persistedIds));
        const freshSummaries = await buildProductSummaries(freshRows);
        for (let i = 0; i < freshRows.length; i++) {
          const c = freshRows[i];
          if (c.barcode && rankedByBarcode.has(c.barcode)) continue;
          const scored = scoreAlternativeCandidate({
            summary: freshSummaries[i],
            rawIngredientsText: c.rawIngredientsText,
            declaredAllergensText: c.declaredAllergensText,
            precautionaryText: c.precautionaryText,
            profile,
            dictionary,
            targetWords,
            targetText,
          });
          if (scored) {
            ranked.push(scored);
            if (c.barcode) rankedByBarcode.set(c.barcode, scored);
          }
        }
      }
    }
  }

  // Strictly prioritize tier (allergen compatibility + evidence) FIRST,
  // then category relevance within the same tier, then real community rating
  ranked.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    const catA = isSameCategory(targetWords, targetText, a.product.categories, a.product.name)
      ? 1
      : 0;
    const catB = isSameCategory(targetWords, targetText, b.product.categories, b.product.name)
      ? 1
      : 0;
    if (catB !== catA) return catB - catA;
    const ra = a.product.averageRating ?? 0;
    const rb = b.product.averageRating ?? 0;
    if (rb !== ra) return rb - ra;
    return (b.product.hasIngredients ? 1 : 0) - (a.product.hasIngredients ? 1 : 0);
  });

  // Deduplicate by brand + normalized core name so the pyramid showcases diverse Indian products
  const seenKeys = new Set<string>();
  const deduped: AlternativeRecommendation[] = [];
  for (const item of ranked) {
    const coreBrand = (item.product.brandName || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);
    const coreName = item.product.name
      .toLowerCase()
      .replace(/\b\d+\s*(g|gm|gms|kg|ml|l|pack)\b/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 28);
    const key = `${coreBrand}::${coreName}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(item);
  }

  // Cap per tier neatly so the pyramid stays scannable and balanced
  const t1 = deduped.filter((r) => r.tier === 1).slice(0, 4);
  const t2 = deduped.filter((r) => r.tier === 2).slice(0, 4);
  const t3 = deduped.filter((r) => r.tier === 3).slice(0, 4);
  return [...t1, ...t2, ...t3];
}

export async function getProductReport(
  productId: number,
  viewerUserId: number | null,
): Promise<ProductReport | null> {
  await ensureReferenceDataSeeded();
  const rows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (rows.length === 0) return null;
  const prod = rows[0];

  const [
    summaries,
    dictionary,
    nutRows,
    claimsRows,
    chainRows,
    eventRows,
    reviewRows,
    correctionRows,
    allUsers,
    allSources,
    profile,
  ] = await Promise.all([
    buildProductSummaries([prod]),
    loadIngredientDictionary(),
    db.select().from(productNutrition).where(eq(productNutrition.productId, productId)).limit(1),
    db.select().from(productClaims).where(eq(productClaims.productId, productId)),
    db.select().from(supplyChainRecords).where(eq(supplyChainRecords.productId, productId)),
    db
      .select()
      .from(verificationEvents)
      .where(eq(verificationEvents.productId, productId))
      .orderBy(desc(verificationEvents.createdAt)),
    db
      .select()
      .from(communityReviews)
      .where(eq(communityReviews.productId, productId))
      .orderBy(desc(communityReviews.createdAt)),
    db
      .select()
      .from(communityCorrections)
      .where(eq(communityCorrections.productId, productId))
      .orderBy(desc(communityCorrections.createdAt)),
    db.select().from(users),
    db.select().from(dataSources),
    viewerUserId ? getUserDietaryProfile(viewerUserId) : Promise.resolve(null),
  ]);

  const [allReviewVotes, allCorrectionVotes] = await Promise.all([
    db.select().from(reviewHelpfulVotes),
    db.select().from(correctionHelpfulVotes),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const sourceMap = new Map(allSources.map((s) => [s.id, s]));
  const summary = summaries[0];
  const decoded = decodeIngredients(prod.rawIngredientsText, dictionary);

  const conflictingItems = claimsRows
    .filter((c) => c.verificationStatus === 'CONFLICT')
    .map((c) => c.claimText);

  const allergenAssessment = evaluateAllergenAssessment({
    profile,
    productName: prod.name,
    rawIngredientsText: prod.rawIngredientsText,
    declaredAllergensText: prod.declaredAllergensText,
    precautionaryText: prod.precautionaryText,
    decodedIngredients: decoded,
    sourceName: summary.sourceName ?? 'Product source',
    productVerificationStatus: summary.verificationStatus,
    conflictingClaims: conflictingItems,
  });

  const alternatives = await computeAlternativesForProduct(prod, profile, {
    allowLiveFetch: true,
  });

  const nut = nutRows[0]
    ? {
        basis: (nutRows[0].basis as 'per_100g' | 'per_serving' | 'per_package' | 'unknown') || 'unknown',
        energyKcal: nutRows[0].energyKcal,
        carbohydratesG: nutRows[0].carbohydratesG,
        proteinG: nutRows[0].proteinG,
        totalFatG: nutRows[0].totalFatG,
        saturatedFatG: nutRows[0].saturatedFatG,
        sugarG: nutRows[0].sugarG,
        fiberG: nutRows[0].fiberG,
        sodiumMg: nutRows[0].sodiumMg,
        saltG: nutRows[0].saltG,
        sourceUrl: nutRows[0].sourceUrl,
      }
    : null;

  const unknownItems: string[] = [];
  if (!prod.rawIngredientsText) unknownItems.push('Ingredient list unavailable');
  const unknownIngCount = decoded.filter((d) => !d.isMatched).length;
  if (unknownIngCount > 0) {
    unknownItems.push(`${unknownIngCount} unmapped ingredient token${unknownIngCount === 1 ? '' : 's'}`);
  }
  if (!nut) unknownItems.push('Nutrition facts unavailable');
  if (!prod.declaredAllergensText) unknownItems.push('No separate declared-allergen statement');
  if (!prod.precautionaryText) unknownItems.push('No precautionary may-contain statement provided');

  return {
    product: {
      ...summary,
      rawIngredientsText: prod.rawIngredientsText,
      declaredAllergensText: prod.declaredAllergensText,
      precautionaryText: prod.precautionaryText,
    },
    ingredients: decoded,
    allergenAssessment,
    nutrition: nut,
    alternatives,
    claims: claimsRows.map((c) => ({
      id: c.id,
      claimText: c.claimText,
      verificationStatus: (c.verificationStatus as VerificationStatus) || 'UNVERIFIED',
      evidenceSummary: c.evidenceSummary,
      sourceUrl: c.sourceUrl,
    })),
    supplyChain: chainRows.map((s) => ({
      id: s.id,
      stage: s.stage,
      status: (s.status as VerificationStatus) || 'UNKNOWN',
      details: s.details,
      sourceUrl: s.sourceUrl,
      recordedAt: s.recordedAt.toISOString(),
    })),
    events: eventRows.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      previousStatus: e.previousStatus,
      newStatus: e.newStatus,
      summary: e.summary,
      sourceName: e.sourceId ? sourceMap.get(e.sourceId)?.name ?? null : null,
      actorName: e.actorUserId ? userMap.get(e.actorUserId)?.displayName ?? null : null,
      createdAt: e.createdAt.toISOString(),
    })),
    reviews: reviewRows.map((r) => {
      const votes = allReviewVotes.filter((v) => v.reviewId === r.id);
      const author = userMap.get(r.userId);
      return {
        id: r.id,
        productId: r.productId,
        userId: r.userId,
        authorName: author?.displayName || 'FoodScan Member',
        authorTitle: author?.criticTitle || 'The Ingredient Investigator',
        rating: r.rating,
        title: r.title,
        body: r.body,
        helpfulCount: votes.length,
        viewerVotedHelpful: viewerUserId ? votes.some((v) => v.userId === viewerUserId) : false,
        isAuthor: viewerUserId === r.userId,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    }),
    corrections: correctionRows.map((c) => {
      const votes = allCorrectionVotes.filter((v) => v.correctionId === c.id);
      const author = userMap.get(c.userId);
      return {
        id: c.id,
        productId: c.productId,
        userId: c.userId,
        authorName: author?.displayName || 'FoodScan Contributor',
        fieldName: c.fieldName,
        currentValue: c.currentValue,
        proposedValue: c.proposedValue,
        evidenceNote: c.evidenceNote,
        sourceUrl: c.sourceUrl,
        status: c.status,
        helpfulCount: votes.length,
        viewerVotedHelpful: viewerUserId ? votes.some((v) => v.userId === viewerUserId) : false,
        createdAt: c.createdAt.toISOString(),
      };
    }),
    transparencyNotes: {
      unknownItems,
      conflictingItems,
    },
  };
}

export async function getUserCriticStats(userId: number): Promise<CriticStats> {
  const [userRows, userReviews, userCorrections, allProducts, allRevVotes, allCorrVotes] =
    await Promise.all([
      db.select().from(users).where(eq(users.id, userId)).limit(1),
      db
        .select()
        .from(communityReviews)
        .where(eq(communityReviews.userId, userId))
        .orderBy(desc(communityReviews.createdAt)),
      db
        .select()
        .from(communityCorrections)
        .where(eq(communityCorrections.userId, userId))
        .orderBy(desc(communityCorrections.createdAt)),
      db.select().from(products),
      db.select().from(reviewHelpfulVotes),
      db.select().from(correctionHelpfulVotes),
    ]);

  const u = serializeUser(userRows[0]);
  const prodMap = new Map(allProducts.map((p) => [p.id, p.name]));

  const myReviewIds = new Set(userReviews.map((r) => r.id));
  const myCorrIds = new Set(userCorrections.map((c) => c.id));

  const reviewVotes = allRevVotes.filter((v) => myReviewIds.has(v.reviewId));
  const corrVotes = allCorrVotes.filter((v) => myCorrIds.has(v.correctionId));
  const helpfulVotesReceived = reviewVotes.length + corrVotes.length;

  // Transparent calculation: count unique other members who marked this user's reviews/corrections helpful
  const uniqueHelpedUsers = new Set<number>([
    ...reviewVotes.map((v) => v.userId),
    ...corrVotes.map((v) => v.userId),
  ]);
  uniqueHelpedUsers.delete(userId);

  return {
    user: u,
    reviewsCount: userReviews.length,
    correctionsCount: userCorrections.length,
    helpfulVotesReceived,
    consumersHelped: uniqueHelpedUsers.size,
    impactNote:
      uniqueHelpedUsers.size > 0
        ? 'Counted directly from unique members who marked your reviews or corrections helpful.'
        : 'Updates automatically when other members mark your reviews or corrections helpful.',
    recentReviews: userReviews.slice(0, 6).map((r) => ({
      id: r.id,
      productId: r.productId,
      productName: prodMap.get(r.productId) ?? 'Product',
      userId: r.userId,
      authorName: u.displayName,
      authorTitle: u.criticTitle,
      rating: r.rating,
      title: r.title,
      body: r.body,
      helpfulCount: reviewVotes.filter((v) => v.reviewId === r.id).length,
      viewerVotedHelpful: false,
      isAuthor: true,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
    recentCorrections: userCorrections.slice(0, 6).map((c) => ({
      id: c.id,
      productId: c.productId,
      productName: prodMap.get(c.productId) ?? 'Product',
      fieldName: c.fieldName,
      status: c.status,
      createdAt: c.createdAt.toISOString(),
    })),
  };
}

export async function getAllRecentReviews(viewerUserId: number | null) {
  const [rows, allUsers, allProducts, allVotes] = await Promise.all([
    db.select().from(communityReviews).orderBy(desc(communityReviews.createdAt)).limit(40),
    db.select().from(users),
    db.select().from(products),
    db.select().from(reviewHelpfulVotes),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const prodMap = new Map(allProducts.map((p) => [p.id, p.name]));

  return rows.map((r) => {
    const votes = allVotes.filter((v) => v.reviewId === r.id);
    const author = userMap.get(r.userId);
    return {
      id: r.id,
      productId: r.productId,
      productName: prodMap.get(r.productId) ?? 'Product',
      userId: r.userId,
      authorName: author?.displayName || 'FoodScan Member',
      authorTitle: author?.criticTitle || 'The Ingredient Investigator',
      rating: r.rating,
      title: r.title,
      body: r.body,
      helpfulCount: votes.length,
      viewerVotedHelpful: viewerUserId ? votes.some((v) => v.userId === viewerUserId) : false,
      isAuthor: viewerUserId === r.userId,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

export async function listProductsForHub() {
  const indianFilter = or(like(products.barcode, '890%'), isNull(products.barcode));
  const rows = await db
    .select()
    .from(products)
    .where(indianFilter)
    .orderBy(desc(products.updatedAt))
    .limit(20);
  return buildProductSummaries(rows);
}

export async function verifyAndTouchProduct(productId: number, status: VerificationStatus, summary: string, actorUserId?: number) {
  const rows = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (rows.length === 0) return null;
  const prev = rows[0].verificationStatus;
  await db
    .update(products)
    .set({ verificationStatus: status, updatedAt: new Date() })
    .where(eq(products.id, productId));
  await db.insert(verificationEvents).values({
    productId,
    eventType: 'STATUS_REVIEW',
    previousStatus: prev,
    newStatus: status,
    summary,
    actorUserId: actorUserId ?? null,
  });
  return true;
}

export { and };
