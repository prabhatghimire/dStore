'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '@/components/icons';
import { Button, Field, InlineError } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const SHOW_HINT = process.env.NEXT_PUBLIC_SHOW_DEMO_HINT !== 'false';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, ready, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const expired = searchParams.get('expired') === '1';

  useEffect(() => {
    if (ready && user) router.replace('/');
  }, [ready, user, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      router.replace('/');
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy text-base font-bold text-white shadow-sm">
            d
          </span>
          <div className="leading-tight">
            <p className="text-xl font-bold tracking-tight text-ink">dStore</p>
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Wholesale admin</p>
          </div>
        </div>

        <div className="card p-6 sm:p-7">
          <h1 className="text-lg font-semibold text-ink">Sign in to your workspace</h1>
          <p className="mt-1 text-sm text-muted">Manage orders, stock, retailers and khata.</p>

          {expired && !error && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-warn-50 px-3 py-2.5 text-sm text-warn">
              Your session expired. Please sign in again.
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
            <Field label="Email address" required>
              <input
                type="email"
                autoComplete="username"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@dstore.local"
                className="input"
                disabled={loading}
              />
            </Field>

            <Field label="Password" required>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input pr-16"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  tabIndex={-1}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </Field>

            <InlineError message={error} />

            <Button type="submit" loading={loading} className="w-full">
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          {SHOW_HINT && (
            <div className="mt-5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
              <p className="mb-1 flex items-center gap-1.5 font-semibold text-slate-700">
                <Icon name="box" className="h-3.5 w-3.5" /> Demo accounts (seeded)
              </p>
              <p>
                Admin: <span className="font-mono text-slate-800">admin@dstore.local</span> /{' '}
                <span className="font-mono text-slate-800">Admin@12345</span>
              </p>
              <p>
                Manager: <span className="font-mono text-slate-800">manager@dstore.local</span> /{' '}
                <span className="font-mono text-slate-800">Manager@12345</span>
              </p>
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-muted">
          Retailers use the dStore mobile app. Need help? Contact the office.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
