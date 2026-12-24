import { Link, useNavigate } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { trpcClient } from '../lib/trpc';
import { useState } from 'react';
import { Mail, Lock, User, Eye, EyeOff, AlertCircle, CheckCircle } from 'lucide-react';

export function RegisterPage() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    displayName: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);

  const registerMutation = useMutation({
    mutationFn: (input: { email: string; password: string; displayName?: string }) =>
      trpcClient.auth.register.mutate(input),
    onSuccess: () => {
      setSuccess(true);
      setTimeout(() => navigate({ to: '/dashboard' }), 2000);
    },
    onError: (err: any) => {
      if (err.code === 'VALIDATION_ERROR' && err.context) {
        setErrors(err.context);
      } else {
        setErrors({ form: err.message || 'Registration failed. Please try again.' });
      }
    },
  });

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.email) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Invalid email format';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 12) {
      newErrors.password = 'Password must be at least 12 characters';
    }

    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    if (!formData.displayName.trim()) {
      newErrors.displayName = 'Display name is required';
    } else if (formData.displayName.length < 2) {
      newErrors.displayName = 'Display name must be at least 2 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    registerMutation.mutate({
      email: formData.email,
      password: formData.password,
      displayName: formData.displayName.trim(),
    });
  };

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-white dark:bg-gray-950 flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full text-center">
          <div className="w-16 h-16 bg-success-light dark:bg-success/20 rounded-full flex items-center justify-center mx-auto mb-6 animate-fade-in">
            <CheckCircle className="h-8 w-8 text-success" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Account Created!</h2>
          <p className="text-gray-600 dark:text-gray-400">Redirecting to dashboard...</p>
        </div>
      </div>
    );
  }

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
          <h2 className="text-3xl font-bold text-gray-900 dark:text-white">Create your account</h2>
          <p className="mt-2 text-gray-600 dark:text-gray-400">Start securing your digital service payments</p>
        </div>

        <form className="space-y-6" onSubmit={handleSubmit}>
          {errors.form && (
            <div className="flex items-center gap-2 p-3 bg-error-light text-error rounded-lg text-sm animate-fade-in" role="alert">
              <AlertCircle className="h-5 w-5 flex-shrink-0" />
              <span>{errors.form}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="displayName" className="label">Display Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                <input id="displayName" name="displayName" type="text" autoComplete="name" required value={formData.displayName} onChange={(e) => handleChange('displayName', e.target.value)} className={`input pl-10 ${errors.displayName ? 'input-error' : ''}`} placeholder="John Doe" disabled={registerMutation.isPending} />
              </div>
              {errors.displayName && <p className="mt-1 text-sm text-error">{errors.displayName}</p>}
            </div>

            <div>
              <label htmlFor="email" className="label">Email address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                <input id="email" name="email" type="email" autoComplete="email" required value={formData.email} onChange={(e) => handleChange('email', e.target.value)} className={`input pl-10 ${errors.email ? 'input-error' : ''}`} placeholder="you@example.com" disabled={registerMutation.isPending} />
              </div>
              {errors.email && <p className="mt-1 text-sm text-error">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="password" className="label">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={formData.password} onChange={(e) => handleChange('password', e.target.value)} className={`input pl-10 pr-10 ${errors.password ? 'input-error' : ''}`} placeholder="••••••••••••" disabled={registerMutation.isPending} />
                <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {errors.password && <p className="mt-1 text-sm text-error">{errors.password}</p>}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="label">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" aria-hidden="true" />
                <input id="confirmPassword" name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={formData.confirmPassword} onChange={(e) => handleChange('confirmPassword', e.target.value)} className={`input pl-10 ${errors.confirmPassword ? 'input-error' : ''}`} placeholder="••••••••••••" disabled={registerMutation.isPending} />
              </div>
              {errors.confirmPassword && <p className="mt-1 text-sm text-error">{errors.confirmPassword}</p>}
            </div>

            <div className="text-sm text-gray-600 dark:text-gray-400">
              <p>By creating an account, you agree to our <a href="/terms" className="text-primary hover:underline">Terms of Service</a> and <a href="/privacy" className="text-primary hover:underline">Privacy Policy</a>.</p>
            </div>

            <div>
              <button type="submit" className="btn-primary btn-block btn-lg" disabled={registerMutation.isPending}>
                {registerMutation.isPending ? 'Creating account...' : 'Create account'}
              </button>
            </div>
          </div>

          <div className="text-center text-sm text-gray-600 dark:text-gray-400">
            <p>Already have an account? <Link to="/login" className="text-primary hover:underline font-medium">Sign in</Link></p>
          </div>
        </form>
      </div>
    </div>
  );
}