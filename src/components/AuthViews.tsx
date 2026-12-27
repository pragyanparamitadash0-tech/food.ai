import { useState } from 'react';
import { registerWithEmail, signInWithEmail, signInWithGoogle } from '../lib/firebase.ts';

interface AuthViewsProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onSuccess: () => void;
  onBack: () => void;
}

export function AuthViews({ mode, onSwitchMode, onSuccess, onBack }: AuthViewsProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const mapAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'auth/email-already-in-use') return 'An account with this email already exists.';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/password sign-in is not enabled in this Firebase project yet. Use Google Sign-In below (or enable Email/Password in Firebase Console > Authentication).';
    }
    if (code === 'auth/popup-closed-by-user') return 'Sign-in window was closed before completing.';
    return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  };

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      onSuccess();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (!name.trim()) {
        setError('Please enter your name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(name, email, password);
      } else {
        await signInWithEmail(email, password);
      }
      onSuccess();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="glass-panel rounded-xl p-6 sm:p-8">
        <button
          type="button"
          onClick={onBack}
          className="text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
        >
          ← Back to FoodScan
        </button>

        <h1 className="mt-4 font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          {mode === 'login' ? 'Sign in to FoodScan' : 'Create your account'}
        </h1>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          {mode === 'login'
            ? 'Access your saved dietary profile, scanned labels, and Food Critic card.'
            : 'Save personal allergens, track product transparency, and publish reviews.'}
        </p>

        <button
          type="button"
          onClick={() => void handleGoogle()}
          disabled={loading}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-stone-900 px-4 py-2.5 text-sm font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200"
        >
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-stone-500 dark:text-stone-400">
          <span className="h-px flex-1 bg-stone-300/70 dark:bg-stone-700" />
          <span>or with email</span>
          <span className="h-px flex-1 bg-stone-300/70 dark:bg-stone-700" />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {mode === 'register' && (
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
              />
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
          </div>
          {mode === 'register' && (
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-sm text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
              />
            </div>
          )}

          {error && (
            <p className="rounded-md border border-[#a44822]/40 bg-[#f8e0d0]/75 p-2.5 text-xs text-[#6a280e] dark:border-[#d97745]/40 dark:bg-[#421e13]/75 dark:text-[#f7cfb8]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md border border-stone-300 bg-white/80 px-4 py-2 text-sm font-medium text-stone-900 transition-colors hover:bg-stone-100 disabled:opacity-50 dark:border-stone-600 dark:bg-slate-800 dark:text-stone-100 dark:hover:bg-slate-700"
          >
            {loading
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign In with Email'
                : 'Register with Email'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-stone-600 dark:text-stone-400">
          {mode === 'login' ? 'New to FoodScan?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => {
              setError(null);
              onSwitchMode(mode === 'login' ? 'register' : 'login');
            }}
            className="font-semibold text-stone-900 underline underline-offset-2 dark:text-stone-100"
          >
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </div>
    </div>
  );
}
