import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Verification status values mandated for FoodScan transparency
export const VERIFICATION_STATUSES = [
  'VERIFIED',
  'SOURCE_LINKED',
  'UNVERIFIED',
  'CONFLICT',
  'UNKNOWN',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const THEME_OPTIONS = ['floating_crumbs', 'starlit_gazing'] as const;
export type ThemeOption = (typeof THEME_OPTIONS)[number];

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(), // Firebase Auth UID
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  criticTitle: text('critic_title').notNull().default('The Ingredient Investigator'),
  themePreference: text('theme_preference').notNull().default('floating_crumbs'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dietaryProfiles = pgTable('dietary_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  notes: text('notes').notNull().default(''),
  onboardingComplete: boolean('onboarding_complete').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userAllergens = pgTable(
  'user_allergens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    allergenName: text('allergen_name').notNull(),
    severity: text('severity').notNull().default('strict'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_allergens_user_name_idx').on(table.userId, table.allergenName)],
);

export const userSensitivities = pgTable(
  'user_sensitivities',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sensitivityName: text('sensitivity_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_sensitivities_user_name_idx').on(table.userId, table.sensitivityName),
  ],
);

export const userAvoidedIngredients = pgTable(
  'user_avoided_ingredients',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    ingredientName: text('ingredient_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_avoided_user_name_idx').on(table.userId, table.ingredientName),
  ],
);

export const userDietaryPreferences = pgTable(
  'user_dietary_preferences',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    preferenceName: text('preference_name').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('user_prefs_user_name_idx').on(table.userId, table.preferenceName),
  ],
);

export const dataSources = pgTable('data_sources', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  baseUrl: text('base_url').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const brands = pgTable('brands', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  country: text('country'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    barcode: text('barcode').unique(),
    name: text('name').notNull(),
    brandId: integer('brand_id').references(() => brands.id, { onDelete: 'set null' }),
    imageUrl: text('image_url'),
    categories: text('categories').notNull().default(''),
    quantity: text('quantity'),
    servingSize: text('serving_size'),
    rawIngredientsText: text('raw_ingredients_text'),
    declaredAllergensText: text('declared_allergens_text'),
    precautionaryText: text('precautionary_text'),
    verificationStatus: text('verification_status').notNull().default('UNKNOWN'),
    sourceId: integer('source_id').references(() => dataSources.id, { onDelete: 'set null' }),
    sourceUrl: text('source_url'),
    externalId: text('external_id'),
    lastFetchedAt: timestamp('last_fetched_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('products_name_idx').on(table.name)],
);

export const ingredients = pgTable('ingredients', {
  id: serial('id').primaryKey(),
  canonicalName: text('canonical_name').notNull().unique(),
  displayName: text('display_name').notNull(),
  insCode: text('ins_code'),
  eNumber: text('e_number'),
  explanation: text('explanation').notNull(),
  category: text('category').notNull(),
  allergenTags: text('allergen_tags').notNull().default(''),
  isAdditive: boolean('is_additive').notNull().default(false),
  sourceId: integer('source_id').references(() => dataSources.id, { onDelete: 'set null' }),
  sourceUrl: text('source_url'),
  verificationStatus: text('verification_status').notNull().default('SOURCE_LINKED'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ingredientSynonyms = pgTable('ingredient_synonyms', {
  id: serial('id').primaryKey(),
  ingredientId: integer('ingredient_id')
    .references(() => ingredients.id, { onDelete: 'cascade' })
    .notNull(),
  synonym: text('synonym').notNull().unique(),
});

export const productIngredients = pgTable(
  'product_ingredients',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    ingredientId: integer('ingredient_id').references(() => ingredients.id, {
      onDelete: 'set null',
    }),
    originalText: text('original_text').notNull(),
    position: integer('position').notNull(),
    confidence: text('confidence').notNull().default('UNKNOWN'), // HIGH | MEDIUM | UNKNOWN
    isMatched: boolean('is_matched').notNull().default(false),
  },
  (table) => [index('product_ingredients_product_idx').on(table.productId, table.position)],
);

export const productNutrition = pgTable('product_nutrition', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  basis: text('basis').notNull().default('unknown'), // per_100g | per_serving | per_package | unknown
  energyKcal: real('energy_kcal'),
  carbohydratesG: real('carbohydrates_g'),
  proteinG: real('protein_g'),
  totalFatG: real('total_fat_g'),
  saturatedFatG: real('saturated_fat_g'),
  sugarG: real('sugar_g'),
  fiberG: real('fiber_g'),
  sodiumMg: real('sodium_mg'),
  saltG: real('salt_g'),
  sourceUrl: text('source_url'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productAllergenStatements = pgTable('product_allergen_statements', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  statementType: text('statement_type').notNull(), // DECLARED | MAY_CONTAIN
  allergenKey: text('allergen_key').notNull(),
  evidenceText: text('evidence_text').notNull(),
  sourceId: integer('source_id').references(() => dataSources.id, { onDelete: 'set null' }),
  verificationStatus: text('verification_status').notNull().default('SOURCE_LINKED'),
});

export const ocrRecords = pgTable('ocr_records', {
  id: serial('id').primaryKey(),
  productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  originalFilename: text('original_filename').notNull(),
  rawExtractedText: text('raw_extracted_text').notNull(),
  reviewedText: text('reviewed_text'),
  parsedData: jsonb('parsed_data'),
  uncertaintyNotes: text('uncertainty_notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productClaims = pgTable('product_claims', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  claimText: text('claim_text').notNull(),
  verificationStatus: text('verification_status').notNull().default('UNVERIFIED'),
  evidenceSummary: text('evidence_summary').notNull().default(''),
  sourceUrl: text('source_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supplyChainRecords = pgTable('supply_chain_records', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  stage: text('stage').notNull(), // ORIGIN | PROCESSING | PACKAGING | DISTRIBUTION | RETAIL
  status: text('status').notNull().default('UNKNOWN'),
  details: text('details').notNull(),
  sourceUrl: text('source_url'),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

export const verificationEvents = pgTable('verification_events', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  eventType: text('event_type').notNull(), // FETCHED | OCR_INGESTED | CORRECTION_SUBMITTED | STATUS_REVIEW
  previousStatus: text('previous_status'),
  newStatus: text('new_status').notNull(),
  summary: text('summary').notNull(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  sourceId: integer('source_id').references(() => dataSources.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityReviews = pgTable(
  'community_reviews',
  {
    id: serial('id').primaryKey(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    rating: integer('rating').notNull(),
    title: text('title').notNull().default(''),
    body: text('body').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('community_reviews_product_user_idx').on(table.productId, table.userId),
  ],
);

export const reviewHelpfulVotes = pgTable(
  'review_helpful_votes',
  {
    id: serial('id').primaryKey(),
    reviewId: integer('review_id')
      .references(() => communityReviews.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('review_helpful_unique_idx').on(table.reviewId, table.userId)],
);

export const communityCorrections = pgTable('community_corrections', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  fieldName: text('field_name').notNull(),
  currentValue: text('current_value').notNull().default(''),
  proposedValue: text('proposed_value').notNull(),
  evidenceNote: text('evidence_note').notNull().default(''),
  sourceUrl: text('source_url'),
  status: text('status').notNull().default('PENDING'), // PENDING | ACCEPTED | NEEDS_REVIEW
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const correctionHelpfulVotes = pgTable(
  'correction_helpful_votes',
  {
    id: serial('id').primaryKey(),
    correctionId: integer('correction_id')
      .references(() => communityCorrections.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('correction_helpful_unique_idx').on(table.correctionId, table.userId),
  ],
);

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(dietaryProfiles, {
    fields: [users.id],
    references: [dietaryProfiles.userId],
  }),
  allergens: many(userAllergens),
  sensitivities: many(userSensitivities),
  avoidedIngredients: many(userAvoidedIngredients),
  preferences: many(userDietaryPreferences),
  reviews: many(communityReviews),
  corrections: many(communityCorrections),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  source: one(dataSources, { fields: [products.sourceId], references: [dataSources.id] }),
  nutrition: one(productNutrition, {
    fields: [products.id],
    references: [productNutrition.productId],
  }),
  ingredients: many(productIngredients),
  allergenStatements: many(productAllergenStatements),
  claims: many(productClaims),
  supplyChain: many(supplyChainRecords),
  events: many(verificationEvents),
  reviews: many(communityReviews),
  corrections: many(communityCorrections),
}));
