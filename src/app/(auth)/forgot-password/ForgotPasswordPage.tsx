'use client';

import { useState } from 'react';
import Link from 'next/link';

import { supabase } from '@/lib/supabase/client';
import { SUPABASE_FUNCTION_INVOKE_REGION } from '@/lib/supabase/function-region';
import Logo from '@/components/layout/Logo';

function PageHeader({ subtitle }: { subtitle: string }) {
  return (
    <div className="sm:mx-auto sm:w-full sm:max-w-md">
      <div className="flex justify-center">
        <Logo size="2xl" showTagline={false} />
      </div>
      <h2 className="mt-6 text-center text-3xl font-extrabold" style={{ color: '#393e45' }}>
        Wachtwoord vergeten?
      </h2>
      <p className="mt-2 text-center text-base text-gray-600">{subtitle}</p>
    </div>
  );
}

function BackToLoginLink() {
  return (
    <div className="mt-6 text-center">
      <Link
        href="/login"
        className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
      >
        Terug naar inloggen
      </Link>
    </div>
  );
}

function SuccessView({ email }: { email: string }) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-gray-50 py-12 sm:px-6 lg:px-8">
      <PageHeader subtitle="Controleer je e-mail" />
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white px-4 py-8 shadow sm:rounded-lg sm:px-10">
          <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-600">
            <h2 className="mb-2 font-semibold">Verzoek ontvangen</h2>
            <p className="mb-4 text-sm">
              Als er een account bij <strong>{email}</strong> hoort, ontvang je een e-mail met een
              link om je wachtwoord te resetten.
            </p>
            <p className="text-sm">
              Controleer je inbox en je spam-map en klik op de link om je wachtwoord te resetten.
            </p>
          </div>
          <BackToLoginLink />
        </div>
      </div>
    </div>
  );
}

interface ResetFormViewProps {
  email: string;
  error: string;
  loading: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => Promise<void>;
}

function ResetFormView({ email, error, loading, onEmailChange, onSubmit }: ResetFormViewProps) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-gray-50 py-12 sm:px-6 lg:px-8">
      <PageHeader subtitle="Vul je e-mailadres in en we sturen je een link om je wachtwoord te resetten." />
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white px-4 py-8 shadow sm:rounded-lg sm:px-10">
          <form onSubmit={onSubmit} className="space-y-6">
            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}
            <input
              type="email"
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
              placeholder="E-mailadres"
              required
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'Verzenden...' : 'Reset link verzenden'}
            </button>
          </form>
          <BackToLoginLink />
        </div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const { error: invokeError } = await supabase.functions.invoke('forgot-password', {
        body: { email, platform: 'web' },
        region: SUPABASE_FUNCTION_INVOKE_REGION,
      });
      if (invokeError) {
        throw invokeError;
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
    return <SuccessView email={email} />;
  }

  return (
    <ResetFormView
      email={email}
      error={error}
      loading={loading}
      onEmailChange={setEmail}
      onSubmit={handleResetPassword}
    />
  );
}
