import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { trpcClient } from '../lib/trpc';
import { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, AlertCircle } from 'lucide-react';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showMFA, setShowMFA] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loginMutation = useMutation({
    mutationFn: (input: { email: string; password: string; mfaCode?: string }) =>
      trpcClient.auth.login.mutate(input),
    onSuccess: (data) => {
      if (data.session && data.user.mfaEnabled && !mfaCode) {
        setShowMFA(true);
        setError('MFA code required');
      } else {
        navigate({ to: '/dashboard' });
      }
    },
    onError: (err: any) => {
      if (err.code === 'MFA_REQUIRED') {
        setShowMFA(true);
        setError('MFA code required');
      } else {
        setError(err.message || 'Login failed. Please check your credentials.');
      }
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    loginMutation.mutate({ email, password, mfaCode: showMFA ? mfaCode : undefined });
  };

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-white mb-8">
            <svg className="h-10 w-10 text-blue-600" viewBox="0 0 32 32" fill="none">
              <circle cx="16" cy="16" r="14" stroke="currentColor" strokeWidth="2" />
              <path d="M10 16c0-3.3 2.7-6 6-6s6 2.7 6 6-2.7 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M16 10v6l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Escrow Pigeon</span>
          </Link>
          <h2 className="text-3xl font-bold text-gray-900 dark:text-white">Welcome back</h2>
          <p className="mt-2 text-gray-600 dark:text-gray-400">Sign in to your account to continue</p>
        </div>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="flex items-center gap-2 p-3 bg-error-light text-error rounded-lg text-sm animate-fade-in" role="alert">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="email" className="label">Email address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input pl-10" placeholder="you@example.com" disabled={loginMutation.isPending} />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="label">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="input pl-10 pr-10" placeholder="••••••••" disabled={loginMutation.isPending} />
                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {showMFA && (
              <div className="space-y-2 p-4 bg-primary-light dark:bg-primary/20 rounded-lg animate-slide-down">
                <label htmlFor="mfaCode" className="label">MFA Code</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                  <input id="mfaCode" name="mfaCode" type="text" autoComplete="one-time-code" required value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="input pl-10 text-center text-xl tracking-widest" placeholder="000000" maxLength={6} disabled={loginMutation.isPending} />
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-400">Enter the 6-digit code from your authenticator app</p>
              </div>
            )}

            <div>
              <button type="submit" className="btn-primary btn-block btn-lg" disabled={loginMutation.isPending}>
                {loginMutation.isPending ? 'Signing in...' : 'Sign in'}
              </button>
            </div>
          </div>

          <div className="text-center text-sm text-gray-600 dark:text-gray-400">
            <p>Don't have an account? <Link to="/register" className="text-primary hover:underline font-medium">Sign up</Link></p>
            <p className="mt-2"><a href="/forgot-password" className="text-primary hover:underline font-medium">Forgot password?</a></p>
          </div>
        </form>
      </div>
    </div>
  );
}