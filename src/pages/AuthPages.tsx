import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plane, Eye, EyeOff } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await login(email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  return (
    <AppShell>
      <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="bg-[#14151b] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div className="flex items-center gap-2.5 mb-6">
            <span className="w-9 h-9 rounded-lg bg-[#e50924] flex items-center justify-center text-white">
              <Plane className="w-5 h-5 -rotate-12" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold text-white leading-tight">Sign In</h1>
              <p className="text-xs text-zinc-400">Access your Aviator wallet &amp; live rounds</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Email or Username
              </label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e50924]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e50924]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-lg aviator-btn-bet text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-zinc-400">
            New to Aviator?{' '}
            <Link to="/register" className="text-[#38bdf8] hover:underline font-medium">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}

export function RegisterPage() {
  const { register, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRef = searchParams.get('ref') || '';

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState(initialRef.toUpperCase());
  const [ageVerified, setAgeVerified] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!ageVerified) {
      setError('You must confirm you are 18 years or older.');
      return;
    }
    try {
      await register({
        email: email.trim(),
        username: username.trim(),
        password,
        referralCode: referralCode.trim() || undefined,
        ageVerified,
      });
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  return (
    <AppShell>
      <div className="max-w-md mx-auto px-4 py-10 sm:py-14">
        <div className="bg-[#14151b] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-xl">
          <div className="flex items-center gap-2.5 mb-6">
            <span className="w-9 h-9 rounded-lg bg-[#e50924] flex items-center justify-center text-white">
              <Plane className="w-5 h-5 -rotate-12" />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold text-white leading-tight">
                Create Account
              </h1>
              <p className="text-xs text-zinc-400">Join live rounds &amp; referral rewards</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e50924]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Username (3–24 chars)
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                pattern="^[a-zA-Z0-9_]+$"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="sky_pilot99"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e50924]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Password (min 8 chars)
              </label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full h-11 pl-3.5 pr-10 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e50924]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Invite / Referral Code <span className="text-zinc-500">(optional)</span>
              </label>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="e.g. AV9X4K2M"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#e50924] uppercase"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-zinc-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={ageVerified}
                onChange={(e) => setAgeVerified(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[#22a53d]"
              />
              <span>I confirm that I am at least 18 years old and agree to play responsibly.</span>
            </label>

            {error && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-lg aviator-btn-bet text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {loading ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-zinc-400">
            Already registered?{' '}
            <Link to="/login" className="text-[#38bdf8] hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
