interface LandingViewProps {
  onSignIn: () => void;
  onRegister: () => void;
  onExplore: () => void;
}

export function LandingView({ onSignIn, onRegister, onExplore }: LandingViewProps) {
  return (
    <div className="min-h-screen text-stone-900 dark:text-stone-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-8 border-b border-stone-300/60 px-6 py-4 dark:border-stone-700/60">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="font-display text-xl font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0 dark:text-stone-100"
        >
          FoodScan
        </button>

        <nav className="hidden items-center gap-7 text-sm font-medium text-stone-600 md:flex dark:text-stone-300">
          <button
            type="button"
            onClick={onExplore}
            className="hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Dashboard
          </button>
          <a
            href="#research-method"
            className="hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Method
          </a>
          <a
            href="#transparency"
            className="hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Transparency
          </a>
          <button
            type="button"
            onClick={onRegister}
            className="hover:text-stone-950 whitespace-nowrap shrink-0 dark:hover:text-white"
          >
            Register
          </button>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onSignIn}
            className="rounded-md bg-stone-900 px-4 py-2 text-xs font-medium text-stone-50 transition-colors hover:bg-stone-800 whitespace-nowrap shrink-0 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200"
          >
            Sign In
          </button>
        </div>
      </header>

      {/* Editorial Split Hero */}
      <main className="relative z-10 mx-auto max-w-7xl px-6 py-12 lg:py-20">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center space-y-6 lg:col-span-6">
            <p className="text-xs font-medium tracking-wider text-stone-600 dark:text-stone-400">
              Editorial Food Transparency &amp; Dietary Intelligence
            </p>
            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-stone-900 sm:text-5xl lg:text-6xl dark:text-stone-100">
              Read every food label like a research dossier.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-stone-700 dark:text-stone-300">
              Scan Indian packaged food barcodes, photograph back-of-pack labels, decode INS
              additives in plain language, and discover verified Indian-brand alternatives matched
              to your personal allergen profile.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onRegister}
                className="rounded-md bg-stone-900 px-5 py-2.5 text-sm font-medium text-stone-50 transition-colors hover:bg-stone-800 whitespace-nowrap dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200"
              >
                Create Food Profile
              </button>
              <button
                type="button"
                onClick={onExplore}
                className="rounded-md border border-stone-400/80 bg-white/60 px-5 py-2.5 text-sm font-medium text-stone-900 transition-colors hover:bg-white whitespace-nowrap dark:border-stone-600 dark:bg-slate-900/50 dark:text-stone-100 dark:hover:bg-slate-800"
              >
                Open Scanner Dashboard
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full overflow-hidden rounded-lg border border-stone-300/70 bg-stone-200/40 dark:border-stone-700/70">
              <img
                src="/src/assets/images/hero_editorial_pantry_1798350147091.jpg"
                alt="Glass apothecary jars of oats, almonds, cardamom, and cocoa beside an open food research notebook"
                className="h-72 w-full object-cover lg:h-full lg:min-h-[420px]"
              />
            </div>
          </div>
        </div>

        {/* Full-width Editorial Index Strip below Hero */}
        <section
          id="research-method"
          className="mt-16 grid grid-cols-1 gap-8 border-t border-stone-300/70 pt-10 md:grid-cols-3 dark:border-stone-700/70"
        >
          <div className="space-y-2">
            <p className="font-mono text-xs text-stone-500 dark:text-stone-400">01</p>
            <h2 className="font-display text-xl font-semibold">Plain-English Decoder</h2>
            <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              Maps ingredients and INS/E-number additives to concise meanings with Codex
              Alimentarius and FSSAI references, flagging unknowns transparently.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs text-stone-500 dark:text-stone-400">02</p>
            <h2 className="font-display text-xl font-semibold">Four-Category Allergen Table</h2>
            <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              Separates declared allergens, precautionary may-contain warnings, possible
              concerns, and insufficient information — never treating missing data as safe.
            </p>
          </div>
          <div id="transparency" className="space-y-2">
            <p className="font-mono text-xs text-stone-500 dark:text-stone-400">03</p>
            <h2 className="font-display text-xl font-semibold">Parchment Nutrition Reports</h2>
            <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              Renders actual product nutrition values and comparable macronutrient charts over an
              archival parchment dossier with full source attribution.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
