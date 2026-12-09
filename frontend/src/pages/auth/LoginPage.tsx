import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/common/Card';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { Eye, EyeOff, LogIn, UserPlus, Sparkles, ShieldCheck, ArrowRight } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, register, loginAsDemoUser, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: { pathname: string } })?.from?.pathname || '/home';

  const switchMode = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!email || !email.includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      try {
        await register(fullName, email, password);
        navigate('/wizard', { replace: true });
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
      }
      return;
    }

    if (!email || !password) {
      setError('Please enter both email and password.');
      return;
    }

    try {
      const loggedUser = await login(email, password);
      if (!loggedUser.profileCompleted) {
        navigate('/wizard', { replace: true });
      } else {
        navigate(from === '/' || from === '/login' ? '/home' : from, { replace: true });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed. Please verify your credentials.');
    }
  };

  const handleQuickSession = async () => {
    const guestUser = await loginAsDemoUser();
    if (!guestUser.profileCompleted) {
      navigate('/wizard', { replace: true });
    } else {
      navigate('/home', { replace: true });
    }
  };

  return (
    <div className="max-w-md mx-auto py-6 sm:py-10 space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 rounded-xl bg-ink text-paper flex items-center justify-center mx-auto shadow-subtle">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-6 h-6"
          >
            <path d="M4 18 L9 10 L14 15 L20 6" />
            <circle cx="20" cy="6" r="2" fill="#D9A441" stroke="none" />
          </svg>
        </div>
        <h1 className="text-2xl font-extrabold text-ink font-serif tracking-tight">
          {mode === 'signup' ? 'Create Your Student Account' : 'Sign In to ScholarPath'}
        </h1>
        <p className="text-xs text-muted max-w-xs mx-auto">
          Deterministic scholarship matching, eligibility receipts, and deadline planning.
        </p>
      </div>

      {/* 1-Click Mode Toggle: Sign In vs Sign Up */}
      <div
        role="tablist"
        aria-label="Account authentication mode"
        className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-paper-surface border border-line shadow-subtle"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signin'}
          onClick={() => switchMode('signin')}
          className={`min-h-[44px] rounded-md text-xs font-bold transition-colors ${
            mode === 'signin' ? 'bg-ink text-paper shadow-subtle' : 'text-muted hover:text-ink'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          onClick={() => switchMode('signup')}
          className={`min-h-[44px] rounded-md text-xs font-bold transition-colors ${
            mode === 'signup' ? 'bg-ink text-paper shadow-subtle' : 'text-muted hover:text-ink'
          }`}
        >
          Sign Up — Create Account
        </button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {mode === 'signup' ? 'New Student Registration' : 'Student Login'}
          </CardTitle>
          <CardDescription>
            {mode === 'signup'
              ? 'Create your account and enter your own student details in 30 seconds.'
              : 'Enter your email and password to access your scholarship dashboard.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-md mb-4 flex items-center gap-2">
              <span className="font-bold">•</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'signup' && (
              <Input
                label="Full Name"
                type="text"
                placeholder="e.g. Ananya Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                autoComplete="name"
              />
            )}

            <Input
              label="Email Address"
              type="email"
              placeholder="e.g. student@scholarpath.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />

            <div className="space-y-1">
              <div className="relative">
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-[34px] text-muted hover:text-ink transition-colors p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {mode === 'signin' && (
                <div className="flex justify-end pt-1">
                  <Link
                    to="/forgot-password"
                    className="text-xs text-muted hover:text-ink underline decoration-dotted transition-colors"
                  >
                    Forgot password?
                  </Link>
                </div>
              )}
            </div>

            {mode === 'signup' && (
              <Input
                label="Confirm Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            )}

            <Button
              type="submit"
              fullWidth
              variant="primary"
              size="lg"
              isLoading={isLoading}
              leftIcon={mode === 'signup' ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
              rightIcon={mode === 'signup' ? <ArrowRight className="w-4 h-4" /> : undefined}
            >
              {mode === 'signup' ? 'Create Account & Set Up Profile' : 'Sign In'}
            </Button>
          </form>

          {/* Quick Student Session Option */}
          <div className="mt-6 pt-5 border-t border-line text-center space-y-3">
            <span className="text-xs text-muted font-medium">
              Prefer trying immediately without email registration?
            </span>
            <Button
              type="button"
              fullWidth
              variant="gold"
              size="md"
              onClick={() => void handleQuickSession()}
              leftIcon={<Sparkles className="w-4 h-4" />}
            >
              Quick Student Session
            </Button>
            <div className="flex items-center justify-center gap-1 text-[11px] text-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-green" />
              <span>Uses Live Engine (Academic Year 2026–27)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="text-center text-xs text-muted">
        Want an instant anonymous check first?{' '}
        <Link to="/quick-check" className="font-bold text-ink hover:underline">
          Try 30-second Quick Check
        </Link>
      </div>
    </div>
  );
};
