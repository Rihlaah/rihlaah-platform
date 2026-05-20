'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';

const INPUT_CLASS =
  'w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none';

function SignupSuccessView() {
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

interface SignupFormFieldsProps {
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
}

function SignupFormFields(props: SignupFormFieldsProps) {
  return (
    <>
      <div>
        <input
          type="email"
          onChange={(e) => props.onEmailChange(e.target.value)}
          placeholder="E-mailadres"
          required
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <input
          type="password"
          onChange={(e) => props.onPasswordChange(e.target.value)}
          placeholder="Wachtwoord (minimaal 6 karakters)"
          required
          className={INPUT_CLASS}
        />
      </div>
      <div>
        <input
          type="password"
          onChange={(e) => props.onConfirmPasswordChange(e.target.value)}
          placeholder="Wachtwoord bevestigen"
          required
          className={INPUT_CLASS}
        />
      </div>
    </>
  );
}

function SignupLoginLink() {
  return (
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
  );
}

interface SignupFormViewProps {
  error: string;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
}

function SignupFormView(props: SignupFormViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <form onSubmit={props.onSubmit} className="space-y-6">
          {props.error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {props.error}
            </div>
          )}
          <SignupFormFields
            onEmailChange={props.onEmailChange}
            onPasswordChange={props.onPasswordChange}
            onConfirmPasswordChange={props.onConfirmPasswordChange}
          />
          <button
            type="submit"
            disabled={props.loading}
            className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.loading ? 'Registreren...' : 'Registreren'}
          </button>
        </form>
        <SignupLoginLink />
      </div>
    </div>
  );
}

function useSignupForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const handleSignup = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    if (password !== confirmPassword) {
      setError('Wachtwoorden komen niet overeen');
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setError('Wachtwoord moet minimaal 6 karakters bevatten');
      setLoading(false);
      return;
    }

    try {
      const { data, error: signUpError } = await supabase.auth.signUp({ email, password });
      if (signUpError) {
        setError(signUpError.message);
      } else if (data.user) {
        setSuccess(true);
        setTimeout(() => router.push('/dashboard'), 2000);
      }
    } catch (_err) {
      setError('Er is een fout opgetreden. Probeer het opnieuw.');
    } finally {
      setLoading(false);
    }
  };

  return { error, loading, success, handleSignup, setEmail, setPassword, setConfirmPassword };
}

export default function SignupPage() {
  const form = useSignupForm();

  if (form.success) {
    return <SignupSuccessView />;
  }

  return (
    <SignupFormView
      error={form.error}
      loading={form.loading}
      onSubmit={form.handleSignup}
      onEmailChange={form.setEmail}
      onPasswordChange={form.setPassword}
      onConfirmPasswordChange={form.setConfirmPassword}
    />
  );
}
