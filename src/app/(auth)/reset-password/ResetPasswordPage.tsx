'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
  decideRecoverySessionStrategy,
  establishRecoverySession,
  type RecoverySessionStrategy,
  resolveSuccessCopyVariant,
  shouldValidateFromAuthEvent,
} from '@/lib/auth/reset-password';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';

function extractRolesFromRows(userRows: { role: string | string[] }[] | null): string[] {
  const rolesSet = new Set<string>();
  if (!userRows) {
    return [];
  }
  for (const row of userRows) {
    if (row?.role == null) {
      continue;
    }
    const roleArray = Array.isArray(row.role) ? row.role : [row.role];
    roleArray.forEach((roleItem) => rolesSet.add(roleItem));
  }
  return Array.from(rolesSet);
}

function LoadingView() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md text-center">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <p className="text-gray-500">Laden...</p>
      </div>
    </div>
  );
}

function SuccessMessage({ userRole }: { userRole: string[] | null }) {
  const variant = resolveSuccessCopyVariant(userRole);
  if (variant === 'app') {
    return (
      <p className="text-sm">
        Je kunt dit venster nu sluiten. Open de Rihlaah app op je phone om in te loggen met je
        nieuwe wachtwoord.
      </p>
    );
  }
  if (variant === 'dashboard') {
    return <p className="text-sm">Je wordt doorgestuurd naar je dashboard...</p>;
  }
  return <p className="text-sm">Je kunt nu inloggen met je nieuwe wachtwoord.</p>;
}

function SuccessView({ userRole }: { userRole: string[] | null }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-600">
          <h2 className="mb-2 font-semibold">Wachtwoord succesvol gewijzigd!</h2>
          <SuccessMessage userRole={userRole} />
        </div>
      </div>
    </div>
  );
}

function InvalidLinkView({ error }: { error: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <div className="rounded-md border border-red-200 bg-red-50 px-6 py-4 text-center text-red-600">
          <h2 className="mb-2 font-semibold">Ongeldige link</h2>
          <p className="mb-4 text-sm">{error}</p>
          <Link
            href="/forgot-password"
            className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
          >
            Vraag een nieuwe reset link aan
          </Link>
        </div>
      </div>
    </div>
  );
}

interface PasswordFieldsProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
}

function PasswordFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmPasswordChange,
}: PasswordFieldsProps) {
  const inputClass =
    'w-full rounded-md border border-yellow-300 px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none';
  return (
    <>
      <input
        type="password"
        value={password}
        onChange={(event) => onPasswordChange(event.target.value)}
        placeholder="Nieuw wachtwoord (minimaal 6 karakters)"
        required
        className={inputClass}
      />
      <input
        type="password"
        value={confirmPassword}
        onChange={(event) => onConfirmPasswordChange(event.target.value)}
        placeholder="Wachtwoord bevestigen"
        required
        className={inputClass}
      />
    </>
  );
}

interface ResetFormViewProps {
  error: string;
  loading: boolean;
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
}

function FormPageHeader() {
  return (
    <>
      <div className="mb-12 text-center">
        <Logo size="2xl" showTagline={true} />
      </div>
      <div className="mb-8">
        <h2 className="mb-2 text-2xl font-bold text-gray-800">Nieuw wachtwoord instellen</h2>
        <p className="text-sm text-gray-600">
          Voer je nieuwe wachtwoord in om je account te beveiligen.
        </p>
      </div>
    </>
  );
}

function ResetFormView({
  error,
  loading,
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmPasswordChange,
  onSubmit,
}: ResetFormViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <FormPageHeader />
        <form onSubmit={onSubmit} className="space-y-6">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}
          <PasswordFields
            password={password}
            confirmPassword={confirmPassword}
            onPasswordChange={onPasswordChange}
            onConfirmPasswordChange={onConfirmPasswordChange}
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Wachtwoord wijzigen...' : 'Wachtwoord wijzigen'}
          </button>
        </form>
        <div className="mt-8 text-center">
          <Link
            href="/login"
            className="font-medium text-yellow-600 transition-colors hover:text-yellow-700"
          >
            Terug naar inloggen
          </Link>
        </div>
      </div>
    </div>
  );
}

async function fetchUserRoleAfterReset(userId: string): Promise<string[] | null> {
  const { data: userRows } = await supabase.from('users').select('role').eq('auth_user_id', userId);

  const roles = extractRolesFromRows(userRows);
  return roles.length > 0 ? roles : null;
}

interface SubmitPasswordOptions {
  password: string;
  confirmPassword: string;
  setError: (msg: string) => void;
  setLoading: (value: boolean) => void;
  setSuccess: (value: boolean) => void;
  setUserRole: (roles: string[] | null) => void;
  onDashboardRedirect: () => void;
}

async function submitPasswordChange(options: SubmitPasswordOptions) {
  const {
    password,
    confirmPassword,
    setError,
    setLoading,
    setSuccess,
    setUserRole,
    onDashboardRedirect,
  } = options;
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
    const { data: authData, error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setLoading(false);
      return;
    }
    if (authData?.user?.id) {
      const roleArray = await fetchUserRoleAfterReset(authData.user.id);
      setUserRole(roleArray);
      if (resolveSuccessCopyVariant(roleArray) === 'dashboard') {
        setTimeout(onDashboardRedirect, 2000);
      }
    }
    setSuccess(true);
  } catch {
    setError('Er is een fout opgetreden. Probeer het opnieuw.');
  } finally {
    setLoading(false);
  }
}

const recoveryAuthClient = {
  setSession: (credentials: { access_token: string; refresh_token: string }) =>
    supabase.auth.setSession(credentials),
  exchangeCodeForSession: (authCode: string) => supabase.auth.exchangeCodeForSession(authCode),
};

async function getSessionUserId(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
}

interface RecoveryInitHandlers {
  setIsValidSession: (value: boolean) => void;
  setError: (message: string) => void;
}

// Recovery credentials are present in the URL. Establish the recovery session
// and NEVER fall back to a pre-existing (possibly wrong-account) session: a
// stale session must not be reused to change the wrong user's password.
async function initFromRecoveryCredentials(
  strategy: Exclude<RecoverySessionStrategy, { kind: 'none' }>,
  handlers: RecoveryInitHandlers,
): Promise<void> {
  const preExistingUserId = await getSessionUserId();

  const established = await establishRecoverySession(recoveryAuthClient, strategy);
  if (established) {
    handlers.setIsValidSession(true);
    return;
  }

  // Establishment failed. supabase-js's auto detectSessionInUrl may still have
  // won the `?code=` exchange race and minted the recovery session. Trust the
  // current session ONLY when it belongs to a different user than the
  // pre-existing one — i.e. it was freshly minted from the recovery link, not a
  // stale login left over from before.
  const currentUserId = await getSessionUserId();
  if (currentUserId && currentUserId !== preExistingUserId) {
    handlers.setIsValidSession(true);
    return;
  }

  handlers.setError('De herstel-link is ongeldig of verlopen. Vraag een nieuwe link aan.');
}

function useSessionInit(
  setIsValidSession: (value: boolean) => void,
  setError: (message: string) => void,
) {
  useEffect(() => {
    const initSession = async () => {
      // Apply recovery credentials from the URL BEFORE reusing any existing
      // session. A pre-existing session may belong to a different account, and
      // reusing it would change the wrong user's password.
      const strategy = decideRecoverySessionStrategy({
        hash: typeof window !== 'undefined' ? window.location.hash : '',
        search: typeof window !== 'undefined' ? window.location.search : '',
      });
      if (strategy.kind !== 'none') {
        await initFromRecoveryCredentials(strategy, { setIsValidSession, setError });
        return;
      }

      // No recovery params in the URL: reuse an existing session. This covers a
      // page refresh after the recovery link was already consumed.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        setIsValidSession(true);
      }
    };

    initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (shouldValidateFromAuthEvent(event)) {
        setIsValidSession(true);
      }
    });

    return () => subscription.unsubscribe();
  }, [setIsValidSession, setError]);
}

function ResetPasswordForm() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [userRole, setUserRole] = useState<string[] | null>(null);
  const [isValidSession, setIsValidSession] = useState(false);
  const router = useRouter();

  useSessionInit(setIsValidSession, setError);

  const handleResetPassword = (event: React.FormEvent) => {
    event.preventDefault();
    submitPasswordChange({
      password,
      confirmPassword,
      setError,
      setLoading,
      setSuccess,
      setUserRole,
      onDashboardRedirect: () => router.push('/dashboard'),
    });
  };

  if (!isValidSession && !error) {
    return <LoadingView />;
  }
  if (success) {
    return <SuccessView userRole={userRole} />;
  }
  if (error && !isValidSession) {
    return <InvalidLinkView error={error} />;
  }

  return (
    <ResetFormView
      error={error}
      loading={loading}
      password={password}
      confirmPassword={confirmPassword}
      onPasswordChange={setPassword}
      onConfirmPasswordChange={setConfirmPassword}
      onSubmit={handleResetPassword}
    />
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white">
          <div className="text-center">
            <Logo size="2xl" showTagline={true} className="mb-4" />
            <p className="text-gray-500">Laden...</p>
          </div>
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
