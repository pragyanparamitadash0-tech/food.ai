export type VerificationStatus =
  | 'VERIFIED'
  | 'SOURCE_LINKED'
  | 'UNVERIFIED'
  | 'CONFLICT'
  | 'UNKNOWN';

export type ThemeOption = 'floating_crumbs' | 'starlit_gazing';

export interface UserAccount {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  criticTitle: string;
  themePreference: ThemeOption;
  createdAt: string;
}

export interface DietaryProfileData {
  allergens: { id?: number; allergenName: string; severity: 'strict' | 'caution' }[];
  sensitivities: string[];
  avoidedIngredients: string[];
  dietaryPreferences: string[];
  notes: string;
  onboardingComplete: boolean;
  updatedAt?: string;
}

export interface NutritionData {
  basis: 'per_100g' | 'per_serving' | 'per_package' | 'unknown';
  energyKcal: number | null;
  carbohydratesG: number | null;
  proteinG: number | null;
  totalFatG: number | null;
  saturatedFatG: number | null;
  sugarG: number | null;
  fiberG: number | null;
  sodiumMg: number | null;
  saltG: number | null;
  sourceUrl: string | null;
}

export interface DecodedIngredient {
  id?: number;
  originalText: string;
  position: number;
  isMatched: boolean;
  confidence: 'HIGH' | 'MEDIUM' | 'UNKNOWN';
  displayName: string;
  canonicalName: string | null;
  insCode: string | null;
  eNumber: string | null;
  explanation: string;
  category: string;
  isAdditive: boolean;
  allergenTags: string[];
  sourceName: string;
  sourceUrl: string | null;
  verificationStatus: VerificationStatus;
}

export type AllergenCategoryKey =
  | 'declared_allergen'
  | 'may_contain'
  | 'possible_concern'
  | 'insufficient_information';

export interface AllergenTableRow {
  key: AllergenCategoryKey;
  label: string;
  defaultDescription: string;
  statusKind: 'finding' | 'none' | 'unavailable' | 'conflict';
  dynamicSummary: string;
  triggered: boolean;
  findings: {
    term: string;
    matchedRestriction: string;
    evidence: string;
    source: string;
    status: VerificationStatus;
  }[];
}

export interface AllergenAssessment {
  summaryLabel: string;
  summaryLevel: 'alert' | 'caution' | 'unknown' | 'clear_in_available_data';
  hasProfile: boolean;
  matchedRestrictions: string[];
  rows: AllergenTableRow[];
  disclaimer: string;
}

export interface ProductSummary {
  id: number;
  barcode: string | null;
  name: string;
  brandName: string | null;
  imageUrl: string | null;
  categories: string;
  quantity: string | null;
  servingSize: string | null;
  verificationStatus: VerificationStatus;
  sourceCode: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  lastFetchedAt: string | null;
  averageRating: number | null;
  reviewCount: number;
  hasIngredients: boolean;
  hasNutrition: boolean;
}

export interface AlternativeRecommendation {
  product: ProductSummary;
  tier: 1 | 2 | 3;
  compatibilityStatus: 'COMPATIBLE_IN_DATA' | 'POSSIBLE_CONCERN' | 'INSUFFICIENT_EVIDENCE';
  compatibilityLabel: string;
  reason: string;
  evidenceNote: string;
  caveat?: string | null;
}

export interface ProductClaimItem {
  id: number;
  claimText: string;
  verificationStatus: VerificationStatus;
  evidenceSummary: string;
  sourceUrl: string | null;
}

export interface SupplyChainItem {
  id: number;
  stage: string;
  status: VerificationStatus;
  details: string;
  sourceUrl: string | null;
  recordedAt: string;
}

export interface VerificationEventItem {
  id: number;
  eventType: string;
  previousStatus: string | null;
  newStatus: string;
  summary: string;
  sourceName: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface ReviewItem {
  id: number;
  productId: number;
  productName?: string;
  userId: number;
  authorName: string;
  authorTitle: string;
  rating: number;
  title: string;
  body: string;
  helpfulCount: number;
  viewerVotedHelpful: boolean;
  isAuthor: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CorrectionItem {
  id: number;
  productId: number;
  userId: number;
  authorName: string;
  fieldName: string;
  currentValue: string;
  proposedValue: string;
  evidenceNote: string;
  sourceUrl: string | null;
  status: string;
  helpfulCount: number;
  viewerVotedHelpful: boolean;
  createdAt: string;
}

export interface ProductReport {
  product: ProductSummary & {
    rawIngredientsText: string | null;
    declaredAllergensText: string | null;
    precautionaryText: string | null;
  };
  ingredients: DecodedIngredient[];
  allergenAssessment: AllergenAssessment;
  nutrition: NutritionData | null;
  alternatives: AlternativeRecommendation[];
  claims: ProductClaimItem[];
  supplyChain: SupplyChainItem[];
  events: VerificationEventItem[];
  reviews: ReviewItem[];
  corrections: CorrectionItem[];
  transparencyNotes: {
    unknownItems: string[];
    conflictingItems: string[];
  };
}

export interface CriticStats {
  user: UserAccount;
  reviewsCount: number;
  correctionsCount: number;
  helpfulVotesReceived: number;
  consumersHelped: number;
  impactNote: string;
  recentReviews: ReviewItem[];
  recentCorrections: {
    id: number;
    productId: number;
    productName: string;
    fieldName: string;
    status: string;
    createdAt: string;
  }[];
}
