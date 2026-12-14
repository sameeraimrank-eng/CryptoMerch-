import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { signInWithGoogleAccount } from '../lib/api';
import type { User } from '../types';

interface AuthPageProps {
  adminConfigured?: boolean;
  initialMode?: 'login' | 'register' | 'admin';
  onAuthSuccess: (user: User) => Promise<void>;
}

export function AuthPage({ initialMode = 'login', onAuthSuccess }: AuthPageProps) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await signInWithGoogleAccount();
      await onAuthSuccess(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('auth/unauthorized-domain')) {
        setError(
          `Domain "${window.location.hostname}" is not authorized in Firebase Authentication yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {initialMode === 'admin' ? 'Administrator Sign In' : 'Sign In to CryptoMerch'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {initialMode === 'admin'
            ? 'Sign in with your authorized administrator Google account to access inventory, order controls, and sales analytics.'
            : 'Sign in with Google to save your cart, place Cash on Delivery orders, and track shipments.'}
        </p>

        {initialMode === 'admin' && (
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
            <span>
              Signing in with your primary administrator Google account also initializes the initial Firestore product catalog, simulated orders, and coin trends automatically if the database is empty.
            </span>
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-6">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="flex w-full items-center justify-center gap-3 rounded-lg bg-[#0B1220] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.77 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09A6.97 6.97 0 0 1 5.47 12c0-.72.13-1.43.37-2.09V7.07H2.18A11.96 11.96 0 0 0 1 12c0 1.94.46 3.77 1.18 5.43l3.66-2.84z"
              />
              <path
                fill="#34A853"
                d="M12 23c3.24 0 5.95-1.07 7.94-2.91l-3.71-2.88c-1.08.72-2.45 1.15-4.23 1.15-2.86 0-5.29-2.31-6.16-5.41H2.18v2.9C3.99 19.53 7.7 23 12 23z"
              />
            </svg>
            <span>{loading ? 'Connecting with Google...' : 'Continue with Google'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
