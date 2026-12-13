'use client';

import Link from 'next/link';

import { buildAppLoginLink } from '@/lib/activation/activation-app-link';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import Logo from '@/components/layout/Logo';

import type { CaptchaChallenge as CaptchaChallengeState } from '@/hooks/useCaptchaChallenge';

export const PRIMARY_BUTTON_CLASS =
  'block w-full rounded-md bg-yellow-400 px-4 py-3 text-center font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50';

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md" data-testid="activation-page">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
    >
      {message}
    </div>
  );
}

function LoginLink() {
  return (
    <Link href="/login" className={PRIMARY_BUTTON_CLASS}>
      Inloggen op het web
    </Link>
  );
}

function AppLoginHint() {
  return (
    <p className="mt-4 text-center text-sm text-gray-600">
      Gebruik je de Rihlaah app? Open de app en log daar in met je e-mailadres en je nieuwe
      wachtwoord.
    </p>
  );
}

// Pilgrims and guides have no web access (card #656): they finish in the app.
// A tapped link: iOS refuses a custom-scheme redirect without a user gesture.
function OpenAppLogin() {
  return (
    <>
      <a href={buildAppLoginLink(window.location.host)} className={PRIMARY_BUTTON_CLASS}>
        Open de Rihlaah app
      </a>
      <p className="mt-4 text-center text-sm text-gray-600">
        Log in de app in met je e-mailadres en je nieuwe wachtwoord.
      </p>
    </>
  );
}

function NextStep({ appOnly }: { appOnly: boolean | null }) {
  if (appOnly === true) {
    return <OpenAppLogin />;
  }
  return (
    <>
      <LoginLink />
      <AppLoginHint />
    </>
  );
}

export function LoadingView() {
  return (
    <PageShell>
      <p className="text-center text-gray-500">Laden...</p>
    </PageShell>
  );
}

export function SuccessView({ email, appOnly }: { email: string | null; appOnly: boolean | null }) {
  return (
    <PageShell>
      <div className="mb-8 rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-700">
        <h2 className="mb-2 text-xl font-semibold">Account geactiveerd</h2>
        <p className="text-sm">
          Je wachtwoord is ingesteld{email ? ` voor ${email}` : ''}. Je kunt nu inloggen.
        </p>
      </div>
      <NextStep appOnly={appOnly} />
    </PageShell>
  );
}

export function UsedView({ appOnly }: { appOnly: boolean | null }) {
  return (
    <PageShell>
      <div className="mb-8 rounded-md border border-blue-200 bg-blue-50 px-6 py-4 text-center text-blue-800">
        <h2 className="mb-2 text-xl font-semibold">Account is al geactiveerd</h2>
        <p className="text-sm">
          Deze link is al gebruikt. Log in met je e-mailadres en wachtwoord. Wachtwoord vergeten?
          Vraag dan een nieuw wachtwoord aan via het inlogscherm.
        </p>
      </div>
      <NextStep appOnly={appOnly} />
    </PageShell>
  );
}

export function InvalidView() {
  return (
    <PageShell>
      <div className="rounded-md border border-red-200 bg-red-50 px-6 py-4 text-center text-red-600">
        <h2 className="mb-2 text-xl font-semibold">Ongeldige activatielink</h2>
        <p className="text-sm">
          Deze link klopt niet of is onvolledig. Open de link opnieuw vanuit je meest recente
          activatiemail, of vraag je organisatie om een nieuwe activatielink.
        </p>
      </div>
    </PageShell>
  );
}

export function UnavailableView({ message }: { message: string }) {
  return (
    <PageShell>
      <ErrorBanner message={message} />
      <button
        type="button"
        onClick={() => window.location.reload()}
        className={PRIMARY_BUTTON_CLASS}
      >
        Opnieuw proberen
      </button>
    </PageShell>
  );
}

interface ExpiredViewProps {
  reason: 'expired' | 'revoked';
  error: string | null;
  busy: boolean;
  captcha: CaptchaChallengeState;
  onResend: () => void;
}

function expiredExplanation(reason: 'expired' | 'revoked'): string {
  if (reason === 'revoked') {
    return 'Er is inmiddels een nieuwere activatielink verstuurd, dus deze link werkt niet meer.';
  }
  return 'Deze activatielink is verlopen. Een activatielink is 14 dagen geldig.';
}

export function ExpiredView({ reason, error, busy, captcha, onResend }: ExpiredViewProps) {
  return (
    <PageShell>
      <div className="mb-8 rounded-md border border-yellow-200 bg-yellow-50 px-6 py-4 text-center text-gray-800">
        <h2 className="mb-2 text-xl font-semibold">Deze link werkt niet meer</h2>
        <p className="text-sm">{expiredExplanation(reason)}</p>
      </div>
      <ErrorBanner message={error} />
      <div className="mb-4">
        <CaptchaChallenge captcha={captcha} />
      </div>
      <button
        type="button"
        onClick={onResend}
        disabled={busy || !captcha.canSubmit}
        className={PRIMARY_BUTTON_CLASS}
      >
        {busy ? 'Bezig...' : 'Stuur nieuwe activatielink'}
      </button>
    </PageShell>
  );
}

export function ResentView() {
  return (
    <PageShell>
      <div className="rounded-md border border-green-200 bg-green-50 px-6 py-4 text-center text-green-700">
        <h2 className="mb-2 text-xl font-semibold">Nieuwe activatielink verstuurd</h2>
        <p className="text-sm">
          Kijk in je inbox (en in je spammap). De nieuwe link is 14 dagen geldig. Oudere links
          werken niet meer.
        </p>
      </div>
    </PageShell>
  );
}
