'use client';

import { useState } from 'react';
import Link from 'next/link';

import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { error } = await supabase.functions.invoke('forgot-password', {
        body: {
          email,
          platform: 'web',
        },
      });

      if (error) {
        throw error;
      }
      setSuccess(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Er is een fout opgetreden. Probeer het opnieuw.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen flex-col justify-center bg-gray-50 py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center">
            <Logo size="2xl" showTagline={false} />
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold" style={{ color: '#393e45' }}>
            Wachtwoord vergeten?
          </h2>
          <p className="mt-2 text-center text-base text-gray-600">Controleer je e-mail</p>
        </div>
        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white px-4 py-8 shadow sm:rounded-lg sm:px-10">
            <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-600">
              <h2 className="mb-2 font-semibold">E-mail verzonden!</h2>
              <p className="mb-4 text-sm">
                We hebben een wachtwoord reset link gestuurd naar <strong>{email}</strong>
              </p>
              <p className="text-sm">
                Controleer je inbox en klik op de link om je wachtwoord te resetten.
              </p>
            </div>
            <div className="mt-6 text-center">
              <Link
                href="/login"
                className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
              >
                Terug naar inloggen
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gray-50 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Logo size="2xl" showTagline={false} />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold" style={{ color: '#393e45' }}>
          Wachtwoord vergeten?
        </h2>
        <p className="mt-2 text-center text-base text-gray-600">
          Vul je e-mailadres in en we sturen je een link om je wachtwoord te resetten.
        </p>
      </div>
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white px-4 py-8 shadow sm:rounded-lg sm:px-10">
          <form onSubmit={handleResetPassword} className="space-y-6">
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
                className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'Verzenden...' : 'Reset link verzenden'}
            </button>
          </form>

          {/* Back to login link */}
          <div className="mt-6 text-center">
            <Link
              href="/login"
              className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
            >
              Terug naar inloggen
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
