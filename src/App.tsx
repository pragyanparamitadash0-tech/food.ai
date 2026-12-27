import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Award,
  BookOpen,
  Camera,
  FileScan,
  GitBranch,
  HeartPulse,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  PieChart,
  Search,
  ShieldAlert,
  Sun,
  User,
} from 'lucide-react';
import { AtmosphereBackdrop } from './components/AtmosphereBackdrop.tsx';
import { AuthViews } from './components/AuthViews.tsx';
import { BarcodeScannerView } from './components/BarcodeScannerView.tsx';
import { CommunityReviewsView } from './components/CommunityReviewsView.tsx';
import { DecoderToolView } from './components/DecoderToolView.tsx';
import { FoodCriticCardView } from './components/FoodCriticCardView.tsx';
import { LabelOcrView } from './components/LabelOcrView.tsx';
import { LandingView } from './components/LandingView.tsx';
import { ProductReportView } from './components/ProductReportView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { SearchView } from './components/SearchView.tsx';
import { TransparencyHubView } from './components/TransparencyHubView.tsx';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import type {
  DietaryProfileData,
  ProductSummary,
  ThemeOption,
  UserAccount,
} from './types/foodscan.ts';

type ViewId =
  | 'landing'
  | 'login'
  | 'register'
  | 'onboarding'
  | 'dashboard'
  | 'scanner'
  | 'search'
  | 'ocr'
  | 'decoder'
  | 'dietary'
  | 'nutrition'
  | 'alternatives'
  | 'transparency'
  | 'reviews'
  | 'profile'
  | 'critic'
  | 'report';

const DASHBOARD_PANELS: {
  id: ViewId;
  title: string;
  description: string;
  icon: typeof Camera;
}[] = [
  {
    id: 'scanner',
    title: 'Product Scanner',
    description: 'Scan packet barcodes with your camera or enter EAN/UPC digits.',
    icon: Camera,
  },
  {
    id: 'search',
    title: 'Manual Product Search',
    description: 'Query your saved PostgreSQL archive and Open Food Facts live.',
    icon: Search,
  },
  {
    id: 'ocr',
    title: 'Label Intelligence',
    description: 'Upload back-of-pack photos to extract and review ingredients.',
    icon: FileScan,
  },
  {
    id: 'decoder',
    title: 'Ingredient Decoder',
    description: 'Translate ingredients and INS/E-number additives plainly.',
    icon: BookOpen,
  },
  {
    id: 'dietary',
    title: 'Dietary Intelligence',
    description: 'Check ingredients against your four-category allergen table.',
    icon: ShieldAlert,
  },
  {
    id: 'nutrition',
    title: 'Nutrition Analysis',
    description: 'Inspect macronutrient charts over antique parchment reports.',
    icon: PieChart,
  },
  {
    id: 'alternatives',
    title: 'Better Alternatives',
    description: 'Explore three-tier recommendations ranked by compatibility first.',
    icon: HeartPulse,
  },
  {
    id: 'transparency',
    title: 'Product Transparency',
    description: 'Audit provenance, verification statuses, and integrity events.',
    icon: GitBranch,
  },
  {
    id: 'reviews',
    title: 'Community Reviews',
    description: 'Read honest consumer notes and mark helpful contributions.',
    icon: MessageSquare,
  },
  {
    id: 'profile',
    title: 'My Food Profile',
    description: 'Edit allergens, sensitivities, preferences, and theme atmosphere.',
    icon: User,
  },
];

export default function App() {
  const [view, setView] = useState<ViewId>('landing');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<DietaryProfileData | null>(null);
  const [theme, setTheme] = useState<ThemeOption>('floating_crumbs');
  const [recentProducts, setRecentProducts] = useState<ProductSummary[]>([]);
  const [capturedOcrFile, setCapturedOcrFile] = useState<File | null>(null);

  // Keep html.dark synchronized strictly with Starlit Gazing theme
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'starlit_gazing') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const loadAccount = async () => {
    try {
      const res = await authFetch('/api/auth/me');
      if (!res.ok) return;
      const json = await res.json();
      setUser(json.user);
      setProfile(json.profile);
      setTheme(json.user.themePreference);
      return json;
    } catch {
      return undefined;
    }
  };

  const loadRecentProducts = async () => {
    try {
      const res = await fetch('/api/products');
      if (res.ok) {
        const json = await res.json();
        setRecentProducts(json.products ?? []);
      }
    } catch {
      // ignore initial offline error
    }
  };

  useEffect(() => {
    void loadRecentProducts();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const data = await loadAccount();
        if (data?.user && view === 'landing') {
          setView(data.profile?.onboardingComplete ? 'dashboard' : 'onboarding');
        }
      } else {
        setUser(null);
        setProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const handleThemeChange = async (next: ThemeOption) => {
    setTheme(next);
    if (user) {
      setUser({ ...user, themePreference: next });
      try {
        await authFetch('/api/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ themePreference: next }),
        });
      } catch {
        // ignore network blip
      }
    }
  };

  const handleOpenReport = (productId: number) => {
    setSelectedProductId(productId);
    setView('report');
    void loadRecentProducts();
  };

  const handleAuthSuccess = async () => {
    const data = await loadAccount();
    if (data?.profile && !data.profile.onboardingComplete) {
      setView('onboarding');
    } else {
      setView('dashboard');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    setProfile(null);
    setView('landing');
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f1e8] text-stone-700 dark:bg-[#0d1321] dark:text-stone-300">
        <p className="font-display text-xl">Loading FoodScan…</p>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-stone-900 dark:text-stone-100">
      <AtmosphereBackdrop theme={theme} />

      <div className="relative z-10">
        {view === 'landing' && (
          <LandingView
            onSignIn={() => setView('login')}
            onRegister={() => setView('register')}
            onExplore={() => setView('dashboard')}
          />
        )}

        {(view === 'login' || view === 'register') && (
          <AuthViews
            mode={view}
            onSwitchMode={(m) => setView(m)}
            onSuccess={() => void handleAuthSuccess()}
            onBack={() => setView('landing')}
          />
        )}

        {view !== 'landing' && view !== 'login' && view !== 'register' && (
          <div className="mx-auto flex min-h-screen max-w-[1440px] flex-col">
            {/* Compact Workspace Top Bar (3 zones) */}
            <header className="sticky top-0 z-30 flex items-center justify-between gap-6 border-b border-stone-300/60 bg-[#f6f1e8]/80 px-5 py-3 backdrop-blur-md dark:border-stone-700/60 dark:bg-[#0d1321]/80">
              <button
                type="button"
                onClick={() => setView('dashboard')}
                className="font-display text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0 dark:text-stone-100"
              >
                FoodScan
              </button>

              <nav className="hidden items-center gap-5 text-xs font-medium text-stone-600 lg:flex dark:text-stone-300">
                <button
                  type="button"
                  onClick={() => setView('dashboard')}
                  className={`whitespace-nowrap shrink-0 hover:text-stone-950 dark:hover:text-white ${view === 'dashboard' ? 'text-stone-950 underline underline-offset-4 dark:text-white' : ''}`}
                >
                  Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setView('scanner')}
                  className={`whitespace-nowrap shrink-0 hover:text-stone-950 dark:hover:text-white ${view === 'scanner' ? 'text-stone-950 underline underline-offset-4 dark:text-white' : ''}`}
                >
                  Scanner
                </button>
                <button
                  type="button"
                  onClick={() => setView('ocr')}
                  className={`whitespace-nowrap shrink-0 hover:text-stone-950 dark:hover:text-white ${view === 'ocr' ? 'text-stone-950 underline underline-offset-4 dark:text-white' : ''}`}
                >
                  Label OCR
                </button>
                <button
                  type="button"
                  onClick={() => setView('decoder')}
                  className={`whitespace-nowrap shrink-0 hover:text-stone-950 dark:hover:text-white ${view === 'decoder' ? 'text-stone-950 underline underline-offset-4 dark:text-white' : ''}`}
                >
                  Decoder
                </button>
                <button
                  type="button"
                  onClick={() => (user ? setView('critic') : setView('login'))}
                  className={`whitespace-nowrap shrink-0 hover:text-stone-950 dark:hover:text-white ${view === 'critic' ? 'text-stone-950 underline underline-offset-4 dark:text-white' : ''}`}
                >
                  Critic Card
                </button>
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                {user ? (
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-stone-300/80 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-200/60 whitespace-nowrap dark:border-stone-600 dark:text-stone-200 dark:hover:bg-slate-800"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setView('login')}
                    className="rounded-md bg-stone-900 px-3.5 py-1.5 text-xs font-medium text-stone-50 hover:bg-stone-800 whitespace-nowrap dark:bg-stone-100 dark:text-stone-900"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </header>

            <main className="flex-1 px-5 py-8 sm:px-8">
              {/* DASHBOARD WITH ALL 10 FROSTED-GLASS PANELS */}
              {view === 'dashboard' && (
                <div className="mx-auto max-w-6xl space-y-8">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                        {user
                          ? `Welcome back, ${user.displayName}`
                          : 'Editorial Food Intelligence Workspace'}
                      </p>
                      <h1 className="font-display text-3xl font-semibold text-stone-900 sm:text-4xl dark:text-stone-100">
                        FoodScan Research Desk
                      </h1>
                    </div>

                    {/* Atmosphere Environment Selector */}
                    <div className="flex items-center gap-1 rounded-lg border border-stone-300/70 bg-white/50 p-1 backdrop-blur-sm dark:border-stone-700 dark:bg-slate-900/50">
                      <button
                        type="button"
                        onClick={() => void handleThemeChange('floating_crumbs')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          theme === 'floating_crumbs'
                            ? 'bg-stone-900 text-stone-50'
                            : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'
                        }`}
                      >
                        <Sun className="h-3.5 w-3.5" />
                        Floating Crumbs
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleThemeChange('starlit_gazing')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          theme === 'starlit_gazing'
                            ? 'bg-stone-100 text-stone-900'
                            : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'
                        }`}
                      >
                        <Moon className="h-3.5 w-3.5" />
                        Starlit Gazing
                      </button>
                    </div>
                  </div>

                  {/* 10 Separate Frosted-Glass Feature Panels */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    {DASHBOARD_PANELS.map((panel) => {
                      const Icon = panel.icon;
                      return (
                        <button
                          key={panel.id}
                          type="button"
                          onClick={() => {
                            if (panel.id === 'profile' && !user) {
                              setView('login');
                              return;
                            }
                            if (
                              (panel.id === 'dietary' ||
                                panel.id === 'nutrition' ||
                                panel.id === 'alternatives') &&
                              recentProducts.length > 0
                            ) {
                              handleOpenReport(recentProducts[0].id);
                              return;
                            }
                            setView(panel.id);
                          }}
                          className="glass-panel group flex flex-col items-start rounded-xl p-5 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-stone-500/60 dark:hover:border-stone-300/40"
                        >
                          <Icon
                            className="h-5 w-5 text-[#9a441f] dark:text-[#e8a882]"
                            strokeWidth={1.6}
                          />
                          <h2 className="mt-4 font-display text-lg font-semibold text-stone-900 group-hover:underline dark:text-stone-100">
                            {panel.title}
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                            {panel.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Secondary quick-access links for Critic Card & recent reports */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="glass-panel rounded-xl p-5 lg:col-span-8">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
                          Recent Research Reports
                        </h3>
                        <button
                          type="button"
                          onClick={() => setView('search')}
                          className="text-xs font-medium text-stone-700 underline underline-offset-2 dark:text-stone-200"
                        >
                          Search all products
                        </button>
                      </div>
                      {recentProducts.length === 0 ? (
                        <div className="mt-4 rounded-md border border-dashed border-stone-400/50 p-6 text-center text-sm text-stone-600 dark:text-stone-300">
                          <p>No products have been scanned yet.</p>
                          <button
                            type="button"
                            onClick={() => setView('scanner')}
                            className="mt-3 rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 dark:bg-stone-100 dark:text-stone-900"
                          >
                            Scan Your First Product
                          </button>
                        </div>
                      ) : (
                        <div className="mt-3 divide-y divide-stone-200/70 dark:divide-stone-700/60">
                          {recentProducts.slice(0, 5).map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleOpenReport(p.id)}
                              className="flex w-full items-center justify-between gap-4 py-2.5 text-left text-sm hover:underline"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                                  {p.name}
                                </p>
                                <p className="text-xs text-stone-500 dark:text-stone-400">
                                  {p.brandName || 'Brand unrecorded'} · {p.verificationStatus}
                                </p>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-stone-500 dark:text-stone-400">
                                {p.barcode || 'Label OCR'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="glass-panel flex flex-col justify-between rounded-xl p-5 lg:col-span-4">
                      <div>
                        <Award
                          className="h-5 w-5 text-[#9a441f] dark:text-[#e8a882]"
                          strokeWidth={1.6}
                        />
                        <h3 className="mt-3 font-display text-xl font-semibold text-stone-900 dark:text-stone-100">
                          Food Critic Card
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                          {user
                            ? `${user.criticTitle}. View your real contribution counts from reviews and corrections.`
                            : 'Sign in to claim your editorial Food Critic identity card and track real community impact.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setView(user ? 'critic' : 'login')}
                        className="mt-4 w-full rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-900"
                      >
                        {user ? 'Open Critic Card' : 'Sign In to Claim'}
                      </button>
                    </div>
                  </div>

                  {/* Quick shortcut bar for narrow viewports */}
                  <div className="flex flex-wrap items-center gap-3 border-t border-stone-300/60 pt-4 text-xs text-stone-500 dark:border-stone-700/60 dark:text-stone-400">
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>
                      FoodScan provides food-information assistance based on available data and
                      is not medical advice or a guarantee of allergen safety.
                    </span>
                  </div>
                </div>
              )}

              {view === 'scanner' && (
                <BarcodeScannerView
                  onOpenReport={handleOpenReport}
                  onGoToOcr={() => setView('ocr')}
                  onCapturedLabel={(file) => {
                    setCapturedOcrFile(file);
                    setView('ocr');
                  }}
                />
              )}

              {view === 'search' && <SearchView onOpenReport={handleOpenReport} />}

              {view === 'ocr' && (
                <LabelOcrView
                  isAuthenticated={Boolean(user)}
                  onRequireLogin={() => setView('login')}
                  onOpenReport={handleOpenReport}
                  initialFile={capturedOcrFile}
                  onConsumeInitialFile={() => setCapturedOcrFile(null)}
                />
              )}

              {(view === 'decoder' ||
                view === 'dietary' ||
                view === 'nutrition' ||
                view === 'alternatives') && <DecoderToolView />}

              {view === 'transparency' && (
                <TransparencyHubView onOpenProduct={handleOpenReport} />
              )}

              {view === 'reviews' && (
                <CommunityReviewsView
                  isAuthenticated={Boolean(user)}
                  onRequireLogin={() => setView('login')}
                  onOpenProduct={handleOpenReport}
                />
              )}

              {(view === 'profile' || view === 'onboarding') && user && profile && (
                <ProfileView
                  user={user}
                  profile={profile}
                  isOnboarding={view === 'onboarding'}
                  onProfileSaved={(next) => setProfile(next)}
                  onThemeChange={(t) => void handleThemeChange(t)}
                  onCompleteOnboarding={() => setView('dashboard')}
                />
              )}

              {view === 'critic' && user && (
                <FoodCriticCardView
                  onUserUpdated={(u) => setUser(u)}
                  onOpenProduct={handleOpenReport}
                />
              )}

              {view === 'report' && selectedProductId !== null && (
                <ProductReportView
                  productId={selectedProductId}
                  isAuthenticated={Boolean(user)}
                  onRequireLogin={() => setView('login')}
                  onBack={() => setView('dashboard')}
                  onSelectProduct={handleOpenReport}
                  onSearchProducts={() => setView('search')}
                  onEditProfile={() => setView('profile')}
                />
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
