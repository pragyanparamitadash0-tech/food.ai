# FoodScan

AI-assisted food ingredient transparency, personalised dietary allergen intelligence, and label research platform.

## Architecture

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Recharts, `html5-qrcode`, Lucide icons.
- **Backend:** Express (`server.ts`) running Vite middleware in development and serving the compiled SPA in production.
- **Database:** PostgreSQL (Cloud SQL) accessed via Drizzle ORM (`src/db/schema.ts`) and a lazy `pg.Pool` using discrete `SQL_*` environment variables.
- **Authentication:** Firebase Authentication (Google Sign-In out of the box, plus Email/Password UI when enabled in Firebase Console) with server-side cryptographic ID token verification via `firebase-admin`.
- **External Data:** Live Open Food Facts API v2 barcode lookup and product search (`src/server/openFoodFacts.ts`).
- **Back-of-Pack Label OCR:** Server-side `@google/genai` Interactions API (`gemini-helium`) in `src/server/geminiOcr.ts` with mandatory user review before saving.

*(Note: This workspace uses a Node.js/TypeScript full-stack runtime with Express + Drizzle ORM + PostgreSQL instead of Python FastAPI so everything runs cleanly in a single deployable server.)*

## Features

1. **Dashboard Atmosphere Themes:** Switch between **Floating Crumbs** (warm editorial travertine) and **Starlit Gazing** (deep midnight contrast), persisted per user in PostgreSQL.
2. **Ten Frosted-Glass Panels:** Product Scanner, Manual Product Search, Label Intelligence, Ingredient Decoder, Dietary Intelligence, Nutrition Analysis, Better Alternatives, Product Transparency, Community Reviews, and My Food Profile.
3. **Four-Category Allergen Warning System:** Exact two-column ember-frosted table (`Declared allergen`, `May contain`, `Possible concern`, `Insufficient information`) checked against the signed-in user's independent profile.
4. **Antique Parchment Nutrition Report:** Actual available product values and comparable macronutrient pie chart rendered over aged coffee-stained parchment (unavailable values are clearly labelled `Unavailable`).
5. **Three-Tier Recommendation Triangle:** Ranks real catalog alternatives strictly prioritising allergen compatibility and evidence strength over community ratings.
6. **Transparency & Traceability:** Tracks `VERIFIED`, `SOURCE_LINKED`, `UNVERIFIED`, `CONFLICT`, and `UNKNOWN` statuses alongside supply-chain placeholders, recorded verification events, and community corrections.
7. **Community Reviews & Food Critic Card:** Authenticated ratings, helpful votes, author edit/delete, and a collectible Food Critic press pass backed strictly by real PostgreSQL counts.

## Environment Variables

Copy `.env.example` to `.env` and populate values:

- `GEMINI_API_KEY` — required server-side for back-of-pack image OCR extraction.
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` — PostgreSQL connection parameters.
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — used solely by `drizzle-kit` schema pushes in development.
- `OPEN_FOOD_FACTS_BASE_URL` — defaults to `https://world.openfoodfacts.org`.

## Database Setup & Migrations

Schema lives in `src/db/schema.ts` with Drizzle Kit configured at `src/db/drizzle.config.ts`.
Push schema updates with:

```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts --force
```

Reference seed data (public food standards, ~50 common ingredients/Indian staples, and INS/E-number additives with synonyms) is inserted idempotently on first request by `src/server/seedData.ts`. No fabricated product records, nutrition numbers, or consumer ratings are seeded.

## Running Locally & Testing

```bash
npm install
npm run dev       # starts Express + Vite on port 3000
npm run build     # builds production frontend bundle
npm run lint      # runs TypeScript type-checking
npx tsx --test tests/foodscan.test.ts
```

## Security & Known Limitations

- API keys (`GEMINI_API_KEY`) and database credentials remain strictly on the server.
- Protected endpoints verify Firebase ID tokens cryptographically and scope all profile, review, and correction mutations to the authenticated user.
- Uploaded OCR images are restricted to JPEG/PNG/WebP up to 6 MB and processed in memory.
- Email/password sign-in requires enabling the Email/Password provider inside Firebase Console > Authentication (Google Sign-In works immediately).
- FoodScan provides food-information assistance based on available data and is **not** medical advice or a guarantee of allergen safety.
