'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';

export default function SignupPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // Validate passwords match
    if (password !== confirmPassword) {
      setError('Wachtwoorden komen niet overeen');
      setLoading(false);
      return;
    }

    // Validate password length
    if (password.length < 6) {
      setError('Wachtwoord moet minimaal 6 karakters bevatten');
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) {
        setError(error.message);
      } else if (data.user) {
        setSuccess(true);
        // Redirect to dashboard after successful signup
        setTimeout(() => {
          router.push('/dashboard');
        }, 2000);
      }
    } catch (_err) {
      setError('Er is een fout opgetreden. Probeer het opnieuw.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-4">
        <div className="w-full max-w-md text-center">
          <div className="mb-12 text-center">
            <Logo size="2xl" showTagline={true} />
          </div>

          <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-green-600">
            <h2 className="mb-2 font-semibold">Registratie succesvol!</h2>
            <p className="text-sm">Je wordt doorgestuurd naar je dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>

        {/* Signup Form */}
        <form onSubmit={handleSignup} className="space-y-6">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}

          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mailadres"
              required
              className="w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Wachtwoord (minimaal 6 karakters)"
              required
              className="w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Wachtwoord bevestigen"
              required
              className="w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Registreren...' : 'Registreren'}
          </button>
        </form>

        {/* Login link */}
        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500">
            Al een account?{' '}
            <Link
              href="/login"
              className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
            >
              Inloggen
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
