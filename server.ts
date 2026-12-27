import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  communityCorrections,
  communityReviews,
  correctionHelpfulVotes,
  ocrRecords,
  reviewHelpfulVotes,
  users,
  verificationEvents,
} from './src/db/schema.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { extractLabelWithGemini } from './src/server/geminiOcr.ts';
import {
  decodeIngredients,
  evaluateAllergenAssessment,
  loadIngredientDictionary,
} from './src/server/ingredientEngine.ts';
import { searchProductsFromOff } from './src/server/openFoodFacts.ts';
import {
  computeAlternativesForProduct,
  getAllRecentReviews,
  getOrCreateUserAccount,
  getProductReport,
  getUserCriticStats,
  getUserDietaryProfile,
  listProductsForHub,
  lookupBarcode,
  saveUserDietaryProfile,
  searchLocalProducts,
  upsertProductFromNormalized,
} from './src/server/productService.ts';
import { products } from './src/db/schema.ts';
import { ensureReferenceDataSeeded } from './src/server/seedData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Allowed MIME types and 6 MB cap for label OCR uploads
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are accepted.'));
    }
  },
});

const CRITIC_TITLES = [
  'The Biscuit Bureau Chief',
  'Chief Crumb Correspondent',
  'The Ingredient Investigator',
  'The Snack Inspector',
  'Label Margin Annotator',
  'Curator of Crispy Evidence',
];

const profileSchema = z.object({
  allergens: z
    .array(
      z.object({
        allergenName: z.string().min(1).max(80),
        severity: z.enum(['strict', 'caution']).optional(),
      }),
    )
    .max(40)
    .default([]),
  sensitivities: z.array(z.string().min(1).max(80)).max(40).default([]),
  avoidedIngredients: z.array(z.string().min(1).max(80)).max(50).default([]),
  dietaryPreferences: z.array(z.string().min(1).max(80)).max(30).default([]),
  notes: z.string().max(1000).default(''),
  onboardingComplete: z.boolean().optional(),
});

const userUpdateSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  criticTitle: z.string().min(1).max(80).optional(),
  themePreference: z.enum(['floating_crumbs', 'starlit_gazing']).optional(),
});

const reviewSchema = z.object({
  productId: z.number().int().positive(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).optional().default(''),
  body: z.string().min(5).max(1500),
});

const correctionSchema = z.object({
  productId: z.number().int().positive(),
  fieldName: z.string().min(2).max(80),
  currentValue: z.string().max(1000).optional().default(''),
  proposedValue: z.string().min(1).max(2000),
  evidenceNote: z.string().max(1000).optional().default(''),
  sourceUrl: z.string().url().optional().or(z.literal('')),
});

const ocrCommitSchema = z.object({
  name: z.string().min(1).max(160),
  brand: z.string().max(120).nullable().optional(),
  barcode: z.string().max(20).nullable().optional(),
  categories: z.string().max(300).optional().default(''),
  rawIngredientsText: z.string().max(5000).nullable().optional(),
  declaredAllergensText: z.string().max(1000).nullable().optional(),
  precautionaryText: z.string().max(1000).nullable().optional(),
  claims: z.array(z.string().max(120)).max(10).optional().default([]),
  nutritionBasis: z
    .enum(['per_100g', 'per_serving', 'per_package', 'unknown'])
    .optional()
    .default('unknown'),
  nutrition: z
    .object({
      energyKcal: z.number().nullable().optional(),
      carbohydratesG: z.number().nullable().optional(),
      proteinG: z.number().nullable().optional(),
      totalFatG: z.number().nullable().optional(),
      saturatedFatG: z.number().nullable().optional(),
      sugarG: z.number().nullable().optional(),
      fiberG: z.number().nullable().optional(),
      sodiumMg: z.number().nullable().optional(),
    })
    .optional(),
  ocrRecordId: z.number().int().positive().optional(),
  sourceType: z.enum(['USER_OCR', 'MANUAL_ENTRY']).optional().default('USER_OCR'),
});

// Helper to ensure safe URL schemes
function sanitizeHttpUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================
// HEALTH & REFERENCE DATA
// ============================================================
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'FoodScan' });
});

app.get('/api/ingredients/dictionary', async (req, res) => {
  try {
    await ensureReferenceDataSeeded();
    const q = String(req.query.q ?? '').trim().toLowerCase();
    const dict = await loadIngredientDictionary();
    const filtered = q
      ? dict.filter(
          (d) =>
            d.displayName.toLowerCase().includes(q) ||
            d.canonicalName.includes(q) ||
            (d.insCode && d.insCode.toLowerCase().includes(q)) ||
            (d.eNumber && d.eNumber.toLowerCase().includes(q)) ||
            d.category.toLowerCase().includes(q) ||
            d.synonyms.some((s) => s.includes(q)),
        )
      : dict;
    res.json({ ingredients: filtered });
  } catch (error) {
    console.error('Ingredient dictionary error:', error);
    res.status(500).json({ error: 'Could not load ingredient reference dictionary.' });
  }
});

app.post('/api/ingredients/decode', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReferenceDataSeeded();
    const parsed = z
      .object({
        text: z.string().min(1).max(6000),
        declaredAllergensText: z.string().max(1000).optional(),
        precautionaryText: z.string().max(1000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide an ingredient list to decode.' });
      return;
    }

    const dict = await loadIngredientDictionary();
    const decoded = decodeIngredients(parsed.data.text, dict);

    let profile = null;
    if (req.user) {
      const account = await getOrCreateUserAccount(req.user.uid, req.user.email ?? '');
      profile = await getUserDietaryProfile(account.id);
    }

    const allergenAssessment = evaluateAllergenAssessment({
      profile,
      rawIngredientsText: parsed.data.text,
      declaredAllergensText: parsed.data.declaredAllergensText ?? null,
      precautionaryText: parsed.data.precautionaryText ?? null,
      decodedIngredients: decoded,
      sourceName: 'Pasted Ingredient Text',
      productVerificationStatus: 'UNVERIFIED',
    });

    res.json({ ingredients: decoded, allergenAssessment });
  } catch (error) {
    console.error('Ingredient decode error:', error);
    res.status(500).json({ error: 'Could not decode ingredient text.' });
  }
});

// ============================================================
// AUTHENTICATED USER & DIETARY PROFILE
// ============================================================
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    const user = await getOrCreateUserAccount(uid, email, displayName);
    const profile = await getUserDietaryProfile(user.id);
    res.json({ user, profile, criticTitles: CRITIC_TITLES });
  } catch (error) {
    console.error('Auth me error:', error);
    res.status(500).json({ error: 'Could not retrieve your account details.' });
  }
});

app.patch('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = userUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update data.' });
      return;
    }
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (parsed.data.displayName) updates.displayName = parsed.data.displayName.trim();
    if (parsed.data.criticTitle) updates.criticTitle = parsed.data.criticTitle.trim();
    if (parsed.data.themePreference) updates.themePreference = parsed.data.themePreference;

    const updated = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, account.id))
      .returning();

    const row = updated[0];
    res.json({
      user: {
        id: row.id,
        uid: row.uid,
        email: row.email,
        displayName: row.displayName,
        criticTitle: row.criticTitle,
        themePreference: row.themePreference,
        createdAt: row.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ error: 'Could not update your account preferences.' });
  }
});

app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const profile = await getUserDietaryProfile(account.id);
    res.json({ profile });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Could not load your dietary profile.' });
  }
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid dietary profile fields.' });
      return;
    }
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const saved = await saveUserDietaryProfile(account.id, parsed.data);
    res.json({ profile: saved });
  } catch (error) {
    console.error('Save profile error:', error);
    res.status(500).json({ error: 'Could not save your dietary profile.' });
  }
});

// ============================================================
// PRODUCTS, BARCODE LOOKUP & OPEN FOOD FACTS
// ============================================================
app.get('/api/products', async (_req, res) => {
  try {
    await ensureReferenceDataSeeded();
    const list = await listProductsForHub();
    res.json({ products: list });
  } catch (error) {
    console.error('List products error:', error);
    res.status(500).json({ error: 'Could not load saved products.' });
  }
});

app.get('/api/products/search', async (req, res) => {
  try {
    await ensureReferenceDataSeeded();
    const q = String(req.query.q ?? '').trim();
    const includeExternal = req.query.external !== 'false';
    if (!q) {
      const local = await listProductsForHub();
      res.json({ localProducts: local, externalProducts: [] });
      return;
    }

    const localProducts = await searchLocalProducts(q);
    let externalProducts: Awaited<ReturnType<typeof searchProductsFromOff>>['products'] = [];
    let externalError: string | undefined;

    if (includeExternal) {
      const offRes = await searchProductsFromOff(q, 10, { indiaOnly: true });
      const localBarcodes = new Set(localProducts.map((p) => p.barcode).filter(Boolean));
      externalProducts = offRes.products.filter((p) => !localBarcodes.has(p.barcode));
      externalError = offRes.error;
    }

    res.json({ localProducts, externalProducts, externalError });
  } catch (error) {
    console.error('Search products error:', error);
    res.status(500).json({ error: 'Product search failed.' });
  }
});

app.post('/api/products/lookup-barcode', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureReferenceDataSeeded();
    const parsed = z.object({ barcode: z.string().min(8).max(20) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid 8 to 14 digit barcode.' });
      return;
    }

    let actorUserId: number | undefined;
    if (req.user) {
      const account = await getOrCreateUserAccount(req.user.uid, req.user.email ?? '');
      actorUserId = account.id;
    }

    const result = await lookupBarcode(parsed.data.barcode, actorUserId);
    if (!result.productId) {
      res.status(404).json({
        error:
          result.error ||
          `No product found for barcode ${parsed.data.barcode.trim()}. You can photograph the back-of-pack label instead.`,
      });
      return;
    }

    res.json({ productId: result.productId, source: result.source });
  } catch (error) {
    console.error('Barcode lookup error:', error);
    res.status(500).json({ error: 'Barcode lookup failed.' });
  }
});

app.get('/api/products/:id/report', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    let viewerUserId: number | null = null;
    if (req.user) {
      const account = await getOrCreateUserAccount(req.user.uid, req.user.email ?? '');
      viewerUserId = account.id;
    }

    const report = await getProductReport(productId, viewerUserId);
    if (!report) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json(report);
  } catch (error) {
    console.error('Product report error:', error);
    res.status(500).json({ error: 'Could not load product research report.' });
  }
});

app.post('/api/products/:id/alternatives/refresh', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const found = await db.select().from(products).where(eq(products.id, productId)).limit(1);
    if (found.length === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    let profile = null;
    if (req.user) {
      const account = await getOrCreateUserAccount(req.user.uid, req.user.email ?? '');
      profile = await getUserDietaryProfile(account.id);
    }

    const alternatives = await computeAlternativesForProduct(found[0], profile, {
      allowLiveFetch: true,
    });
    res.json({ alternatives });
  } catch (error) {
    console.error('Refresh alternatives error:', error);
    res.status(500).json({ error: 'Could not refresh alternatives from Open Food Facts.' });
  }
});

// ============================================================
// LABEL OCR (GEMINI) & MANUAL LABEL SUBMISSION
// ============================================================
app.post('/api/ocr/extract', requireAuth, (req: AuthRequest, res) => {
  upload.single('labelImage')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({
        error:
          uploadErr instanceof Error
            ? uploadErr.message
            : 'Invalid image upload. Use JPEG, PNG, or WebP up to 6 MB.',
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please select a back-of-pack label image to analyse.' });
      return;
    }

    try {
      const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
      const extracted = await extractLabelWithGemini(req.file.buffer, req.file.mimetype);

      const saved = await db
        .insert(ocrRecords)
        .values({
          userId: account.id,
          originalFilename: req.file.originalname.slice(0, 120),
          rawExtractedText: extracted.fullRawText || extracted.rawIngredientsText || '',
          parsedData: extracted,
          uncertaintyNotes: extracted.uncertaintyNotes || '',
        })
        .returning();

      res.json({
        ocrRecordId: saved[0].id,
        extracted,
      });
    } catch (error) {
      console.error('OCR extraction error:', error);
      res.status(500).json({
        error:
          error instanceof Error
            ? error.message
            : 'Could not extract text from the uploaded image.',
      });
    }
  });
});

app.post('/api/ocr/commit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = ocrCommitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include a product name before analysing.' });
      return;
    }

    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const d = parsed.data;
    const cleanBarcode =
      d.barcode && /^\d{8,14}$/.test(d.barcode.trim()) ? d.barcode.trim() : '';

    const productId = await upsertProductFromNormalized(
      {
        barcode: cleanBarcode,
        name: d.name.trim(),
        brand: d.brand?.trim() || null,
        imageUrl: null,
        categories: d.categories || '',
        quantity: null,
        servingSize: null,
        rawIngredientsText: d.rawIngredientsText?.trim() || null,
        declaredAllergensText: d.declaredAllergensText?.trim() || null,
        precautionaryText: d.precautionaryText?.trim() || null,
        sourceUrl: '',
        externalId: '',
        countriesTags: [],
        claims: d.claims ?? [],
        nutrition: d.nutrition
          ? {
              basis:
                d.nutritionBasis === 'per_100g' || d.nutritionBasis === 'per_serving' || d.nutritionBasis === 'per_package'
                  ? d.nutritionBasis
                  : 'unknown',
              energyKcal: d.nutrition.energyKcal ?? null,
              carbohydratesG: d.nutrition.carbohydratesG ?? null,
              proteinG: d.nutrition.proteinG ?? null,
              totalFatG: d.nutrition.totalFatG ?? null,
              saturatedFatG: d.nutrition.saturatedFatG ?? null,
              sugarG: d.nutrition.sugarG ?? null,
              fiberG: d.nutrition.fiberG ?? null,
              sodiumMg: d.nutrition.sodiumMg ?? null,
              saltG: null,
            }
          : null,
      },
      d.sourceType,
      account.id,
    );

    if (d.ocrRecordId) {
      await db
        .update(ocrRecords)
        .set({
          productId,
          reviewedText: d.rawIngredientsText ?? '',
        })
        .where(and(eq(ocrRecords.id, d.ocrRecordId), eq(ocrRecords.userId, account.id)));
    }

    res.status(201).json({ productId });
  } catch (error) {
    console.error('OCR commit error:', error);
    res.status(500).json({ error: 'Could not save the reviewed product label.' });
  }
});

// ============================================================
// COMMUNITY REVIEWS, CORRECTIONS & CRITIC CARD
// ============================================================
app.get('/api/reviews', optionalAuth, async (req: AuthRequest, res) => {
  try {
    let viewerUserId: number | null = null;
    if (req.user) {
      const account = await getOrCreateUserAccount(req.user.uid, req.user.email ?? '');
      viewerUserId = account.id;
    }
    const reviews = await getAllRecentReviews(viewerUserId);
    res.json({ reviews });
  } catch (error) {
    console.error('List reviews error:', error);
    res.status(500).json({ error: 'Could not load community reviews.' });
  }
});

app.post('/api/reviews', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please include a rating (1–5) and a short review.' });
      return;
    }
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const existing = await db
      .select()
      .from(communityReviews)
      .where(
        and(
          eq(communityReviews.productId, parsed.data.productId),
          eq(communityReviews.userId, account.id),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({
        error: 'You have already reviewed this product. Edit your existing review instead.',
      });
      return;
    }

    const inserted = await db
      .insert(communityReviews)
      .values({
        productId: parsed.data.productId,
        userId: account.id,
        rating: parsed.data.rating,
        title: parsed.data.title.trim(),
        body: parsed.data.body.trim(),
      })
      .returning();

    res.status(201).json({ review: inserted[0] });
  } catch (error) {
    console.error('Create review error:', error);
    res.status(500).json({ error: 'Could not save your review.' });
  }
});

app.patch('/api/reviews/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    const parsed = z
      .object({
        rating: z.number().int().min(1).max(5),
        title: z.string().max(120).optional().default(''),
        body: z.string().min(5).max(1500),
      })
      .safeParse(req.body);
    if (!Number.isInteger(reviewId) || !parsed.success) {
      res.status(400).json({ error: 'Invalid review update.' });
      return;
    }

    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const updated = await db
      .update(communityReviews)
      .set({
        rating: parsed.data.rating,
        title: parsed.data.title.trim(),
        body: parsed.data.body.trim(),
        updatedAt: new Date(),
      })
      .where(and(eq(communityReviews.id, reviewId), eq(communityReviews.userId, account.id)))
      .returning();

    if (updated.length === 0) {
      res.status(404).json({ error: 'Review not found or you do not have permission to edit it.' });
      return;
    }
    res.json({ review: updated[0] });
  } catch (error) {
    console.error('Update review error:', error);
    res.status(500).json({ error: 'Could not update your review.' });
  }
});

app.delete('/api/reviews/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const deleted = await db
      .delete(communityReviews)
      .where(and(eq(communityReviews.id, reviewId), eq(communityReviews.userId, account.id)))
      .returning();
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Review not found or permission denied.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ error: 'Could not delete your review.' });
  }
});

app.post('/api/reviews/:id/helpful', requireAuth, async (req: AuthRequest, res) => {
  try {
    const reviewId = Number(req.params.id);
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const existing = await db
      .select()
      .from(reviewHelpfulVotes)
      .where(
        and(eq(reviewHelpfulVotes.reviewId, reviewId), eq(reviewHelpfulVotes.userId, account.id)),
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .delete(reviewHelpfulVotes)
        .where(eq(reviewHelpfulVotes.id, existing[0].id));
      res.json({ voted: false });
    } else {
      await db
        .insert(reviewHelpfulVotes)
        .values({ reviewId, userId: account.id })
        .onConflictDoNothing();
      res.json({ voted: true });
    }
  } catch (error) {
    console.error('Toggle helpful error:', error);
    res.status(500).json({ error: 'Could not update helpful vote.' });
  }
});

app.post('/api/corrections', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = correctionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please specify the field and proposed correction.' });
      return;
    }
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const safeUrl = sanitizeHttpUrl(parsed.data.sourceUrl);
    const inserted = await db
      .insert(communityCorrections)
      .values({
        productId: parsed.data.productId,
        userId: account.id,
        fieldName: parsed.data.fieldName.trim(),
        currentValue: parsed.data.currentValue.trim(),
        proposedValue: parsed.data.proposedValue.trim(),
        evidenceNote: parsed.data.evidenceNote.trim(),
        sourceUrl: safeUrl,
        status: 'PENDING',
      })
      .returning();

    await db.insert(verificationEvents).values({
      productId: parsed.data.productId,
      eventType: 'CORRECTION_SUBMITTED',
      previousStatus: null,
      newStatus: 'PENDING',
      summary: `Correction submitted for "${parsed.data.fieldName.trim()}" pending review.`,
      actorUserId: account.id,
    });

    res.status(201).json({ correction: inserted[0] });
  } catch (error) {
    console.error('Create correction error:', error);
    res.status(500).json({ error: 'Could not submit correction.' });
  }
});

app.post('/api/corrections/:id/helpful', requireAuth, async (req: AuthRequest, res) => {
  try {
    const correctionId = Number(req.params.id);
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const existing = await db
      .select()
      .from(correctionHelpfulVotes)
      .where(
        and(
          eq(correctionHelpfulVotes.correctionId, correctionId),
          eq(correctionHelpfulVotes.userId, account.id),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      await db
        .delete(correctionHelpfulVotes)
        .where(eq(correctionHelpfulVotes.id, existing[0].id));
      res.json({ voted: false });
    } else {
      await db
        .insert(correctionHelpfulVotes)
        .values({ correctionId, userId: account.id })
        .onConflictDoNothing();
      res.json({ voted: true });
    }
  } catch (error) {
    console.error('Toggle correction helpful error:', error);
    res.status(500).json({ error: 'Could not update helpful vote.' });
  }
});

app.get('/api/critic/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const account = await getOrCreateUserAccount(req.user!.uid, req.user!.email ?? '');
    const stats = await getUserCriticStats(account.id);
    res.json({ stats, criticTitles: CRITIC_TITLES });
  } catch (error) {
    console.error('Critic stats error:', error);
    res.status(500).json({ error: 'Could not load your Food Critic card.' });
  }
});

app.get('/api/transparency/events', async (_req, res) => {
  try {
    const events = await db
      .select()
      .from(verificationEvents)
      .orderBy(desc(verificationEvents.createdAt))
      .limit(30);
    res.json({ events });
  } catch (error) {
    console.error('Transparency events error:', error);
    res.status(500).json({ error: 'Could not load integrity ledger events.' });
  }
});

// Catch unknown API routes cleanly
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`FoodScan server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FoodScan server:', err);
  process.exit(1);
});
