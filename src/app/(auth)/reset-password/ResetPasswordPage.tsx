'use client';

import {
  AuthLinkShell,
  LinkNotice,
  LinkPageLink,
  LoadingNotice,
} from '@/components/auth/AuthLinkShell';

import ResetPasswordForm from './ResetPasswordForm';
import { type ResetPasswordFlow, useResetPasswordFlow } from './useResetPasswordFlow';

function UnusableLink({ message, title }: { message: string; title: string }) {
  return (
    <>
      <LinkNotice tone="error" title={title}>
        <p>{message}</p>
      </LinkNotice>
      <LinkPageLink href="/forgot-password">
        Wachtwoord vergeten? Vraag een nieuwe link aan
      </LinkPageLink>
    </>
  );
}

function PasswordChanged() {
  return (
    <>
      <LinkNotice tone="success" title="Wachtwoord gewijzigd">
        <p>Je wachtwoord is gewijzigd. Log opnieuw in.</p>
        <p>Gebruik je de app? Open de app en log in met je nieuwe wachtwoord.</p>
      </LinkNotice>
      <LinkPageLink href="/login">Naar inloggen</LinkPageLink>
    </>
  );
}

function ResetPasswordView({ flow }: { flow: ResetPasswordFlow }) {
  const { view } = flow;
  switch (view.kind) {
    case 'form':
      return <ResetPasswordForm {...flow} />;
    case 'unusable':
      return <UnusableLink title="Deze link werkt niet meer" message={view.message} />;
    case 'error':
      return <UnusableLink title="Er ging iets mis" message={view.message} />;
    case 'done':
      return <PasswordChanged />;
    default:
      return <LoadingNotice />;
  }
}

export default function ResetPasswordPage() {
  const flow = useResetPasswordFlow();
  return (
    <AuthLinkShell>
      <ResetPasswordView flow={flow} />
    </AuthLinkShell>
  );
}
