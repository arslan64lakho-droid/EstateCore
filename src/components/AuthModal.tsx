import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Lock, UserPlus, X } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { SessionUser, UserRole } from '../types';

interface DemoAccount {
  email: string;
  fullName: string;
  role: UserRole;
  agency: string;
}

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (user: SessionUser) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('customer.demo@estateos.pk');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [sandboxHint, setSandboxHint] = useState('');
  const [showDemoList, setShowDemoList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    apiRequest<{ accounts: DemoAccount[]; sandboxPasswordHint: string }>('/api/auth/demo-accounts')
      .then((res) => {
        setAccounts(res.accounts);
        setSandboxHint(res.sandboxPasswordHint);
        if (mode === 'login' && !password) setPassword(res.sandboxPasswordHint);
      })
      .catch(() => {
        // ignore if unreachable
      });
  }, [open, mode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, phone, password, rememberMe }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await apiRequest<{ token: string; user: SessionUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, rememberMe }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'register' ? 'Create EstateOS Account' : 'Sign in to EstateOS'}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-blue-100 bg-white p-6 shadow-2xl eos-scale-in dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              EstateOS Account Access
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {mode === 'register' ? 'Create your free account' : 'Welcome back'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {mode === 'register'
                ? 'Save favorite properties, message agencies directly, and track viewing requests.'
                : 'Sign in as a customer, agency member, or platform administrator.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-blue-50/80 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-950 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setEmail('');
              setPassword('');
              setError('');
            }}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-blue-700 shadow-xs dark:bg-slate-950 dark:text-blue-400'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ali Hassan"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pakistan Mobile Number (Optional)
                </label>
                <input
                  id="auth-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'register' ? 6 : 4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            Keep me signed in on this browser (30 days)
          </label>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {submitting
              ? mode === 'register'
                ? 'Creating account...'
                : 'Signing in...'
              : mode === 'register'
                ? 'Create Account & Continue'
                : 'Sign In & Continue'}
          </button>
        </form>

        {mode === 'login' && accounts.length > 0 && (
          <div className="mt-6 pt-4 border-t border-blue-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowDemoList((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-blue-700 dark:text-slate-400"
            >
              <span>
                Quick Demo Accounts (Password: <span className="font-mono text-slate-800 dark:text-slate-200">{sandboxHint}</span>)
              </span>
              {showDemoList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showDemoList && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {accounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(sandboxHint);
                      setError('');
                    }}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      email === acc.email
                        ? 'border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/40'
                        : 'border-slate-200 bg-slate-50 hover:bg-blue-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:bg-slate-800'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {acc.fullName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {acc.role === 'CUSTOMER' ? 'CUSTOMER (Regular User)' : acc.role.replace(/_/g, ' ')}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
