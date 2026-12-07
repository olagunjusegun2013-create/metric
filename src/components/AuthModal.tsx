import { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { useAuth } from '../context/AuthContext';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'signin' | 'register';
  onClose: () => void;
}

export function AuthModal({ open, initialMode = 'signin', onClose }: AuthModalProps) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, resetPassword } = useAuth();
  const [mode, setMode] = useState<'signin' | 'register' | 'reset'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setUnauthorizedHost(null);
      setMessage(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  const formatAuthError = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const raw = err instanceof Error ? err.message : String(err);
    const combined = `${code} ${raw}`;

    if (combined.includes('auth/unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      setUnauthorizedHost(host);
      return `Google Sign-In is not yet authorized for "${host}". Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    setUnauthorizedHost(null);
    if (combined.includes('auth/operation-not-allowed')) {
      return 'This sign-in provider is not yet enabled in Firebase Console (Authentication → Sign-in method). Try Google Sign-In or enable Email/Password.';
    }
    if (combined.includes('auth/popup-blocked')) {
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again, or sign in with Email below.';
    }
    if (
      combined.includes('auth/popup-closed-by-user') ||
      combined.includes('auth/cancelled-popup-request')
    ) {
      return 'Sign-in popup was closed before completing. Please try again.';
    }
    if (
      combined.includes('auth/invalid-credential') ||
      combined.includes('auth/wrong-password') ||
      combined.includes('auth/user-not-found')
    ) {
      return 'Incorrect email or password. Please check your credentials and try again.';
    }
    if (combined.includes('auth/invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (combined.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (combined.includes('auth/weak-password')) {
      return 'Please choose a stronger password (at least 6 characters).';
    }
    if (combined.includes('auth/too-many-requests')) {
      return 'Too many attempts detected. Please wait a moment and try again.';
    }
    if (combined.includes('auth/network-request-failed')) {
      return 'Network error while reaching the authentication server. Check your connection and try again.';
    }
    return raw;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnauthorizedHost(null);
    setMessage(null);
    setLoading(true);

    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        onClose();
      } else if (mode === 'register') {
        await registerWithEmail(fullName, email, password);
        setMessage(
          'Account created! A verification link has been sent to your email. Please verify your email to sync saved flights and alerts.'
        );
      } else {
        await resetPassword(email);
        setMessage('Password reset instructions sent if an account exists for that email.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setUnauthorizedHost(null);
    setMessage(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <div className="max-w-md w-full max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2
              id="auth-modal-title"
              className="text-xl font-display font-bold text-slate-900 dark:text-white"
            >
              {mode === 'signin'
                ? 'Sign in to MyTrip'
                : mode === 'register'
                  ? 'Create your MyTrip account'
                  : 'Reset password'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Save flights, monitor fare drops, and sync alerts across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close authentication modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium text-slate-900 dark:text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="px-3 text-xs text-slate-400">or with email</span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-full-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Full Name
              </label>
              <input
                id="auth-full-name"
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Adaeze Okafor"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {mode !== 'reset' && (
            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg p-2.5 space-y-1.5"
            >
              <p>{error}</p>
              {unauthorizedHost && (
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline text-rose-700 dark:text-rose-300 hover:opacity-80"
                >
                  <span>Open Firebase Authorized Domains ({firebaseConfig.projectId})</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
          {message && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg p-2.5">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0B192C] dark:bg-sky-600 hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60"
          >
            {loading
              ? 'Processing...'
              : mode === 'signin'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Send Reset Link'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
          {mode === 'signin' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setUnauthorizedHost(null);
                  setMessage(null);
                }}
                className="hover:text-slate-900 dark:hover:text-white underline"
              >
                Create account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError(null);
                  setUnauthorizedHost(null);
                  setMessage(null);
                }}
                className="hover:text-slate-900 dark:hover:text-white underline"
              >
                Forgot password?
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setUnauthorizedHost(null);
                setMessage(null);
              }}
              className="hover:text-slate-900 dark:hover:text-white underline"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
