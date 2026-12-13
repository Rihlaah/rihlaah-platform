'use client';

import { useTranslations } from 'next-intl';

import { type SignInClient, signInLinkFor } from '@/lib/auth/sign-in-link';
import {
  AuthLinkShell,
  LinkNotice,
  LinkPageLink,
  LoadingNotice,
} from '@/components/auth/AuthLinkShell';

import ResetPasswordForm from './ResetPasswordForm';
import { type ResetPasswordFlow, useResetPasswordFlow } from './useResetPasswordFlow';

function UnusableLink({ messageKey, titleKey }: { messageKey: string; titleKey: string }) {
  const translate = useTranslations('auth');
  return (
    <>
      <LinkNotice tone="error" title={translate(titleKey)}>
        <p>{translate(messageKey)}</p>
      </LinkNotice>
      <LinkPageLink href="/forgot-password">
        {translate('resetPassword.requestNewLink')}
      </LinkPageLink>
    </>
  );
}

function PasswordChanged({ signInClient }: { signInClient: SignInClient | null }) {
  const translate = useTranslations('auth');
  return (
    <>
      <LinkNotice tone="success" title={translate('resetPassword.doneTitle')}>
        <p>{translate('resetPassword.doneSignInAgain')}</p>
        <p>{translate('resetPassword.doneApp')}</p>
      </LinkNotice>
      <LinkPageLink href={signInLinkFor(signInClient, process.env.NEXT_PUBLIC_ADMIN_URL)}>
        {translate('linkPage.toLogin')}
      </LinkPageLink>
    </>
  );
}

function ResetPasswordView({ flow }: { flow: ResetPasswordFlow }) {
  const { view } = flow;
  switch (view.kind) {
    case 'form':
      return <ResetPasswordForm {...flow} />;
    case 'unusable':
      return <UnusableLink titleKey="linkPage.unusableTitle" messageKey={view.messageKey} />;
    case 'error':
      return <UnusableLink titleKey="linkPage.errorTitle" messageKey={view.messageKey} />;
    case 'done':
      return <PasswordChanged signInClient={view.signInClient} />;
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
