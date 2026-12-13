'use client';

import { useTranslations } from 'next-intl';

import {
  type EmailChangeLinkFlow,
  type EmailChangeLinkMode,
  useEmailChangeLink,
} from '@/hooks/useEmailChangeLink';

import { FormErrorBanner, PrimaryButton } from './AuthFormParts';
import { AuthLinkShell, LinkNotice, LinkPageLink, LoadingNotice } from './AuthLinkShell';

interface ModeProps {
  mode: EmailChangeLinkMode;
  flow: EmailChangeLinkFlow;
}

function ReadyView({ mode, flow }: ModeProps) {
  const translate = useTranslations('auth.emailChangeLink');
  const translateCommon = useTranslations('common.status');
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">{translate(`${mode}.title`)}</h1>
      <p className="text-sm text-gray-600">{translate(`${mode}.explanation`)}</p>
      {flow.pressError && <FormErrorBanner message={flow.pressError} />}
      <PrimaryButton type="button" disabled={flow.pressing} onClick={() => void flow.press()}>
        {flow.pressing ? translateCommon('busy') : translate(`${mode}.button`)}
      </PrimaryButton>
    </div>
  );
}

function ProblemView({ titleKey, messageKey }: { titleKey: string; messageKey: string }) {
  const translate = useTranslations('auth');
  return (
    <>
      <LinkNotice tone="error" title={translate(titleKey)}>
        <p>{translate(messageKey)}</p>
      </LinkNotice>
      <LinkPageLink href="/login">{translate('linkPage.toLogin')}</LinkPageLink>
    </>
  );
}

function DoneView({ mode }: { mode: EmailChangeLinkMode }) {
  const translate = useTranslations('auth');
  return (
    <>
      <LinkNotice tone="success" title={translate(`emailChangeLink.${mode}.doneTitle`)}>
        <p>{translate(`emailChangeLink.${mode}.doneText`)}</p>
      </LinkNotice>
      <LinkPageLink href="/login">{translate('linkPage.toLogin')}</LinkPageLink>
    </>
  );
}

function LinkView({ mode, flow }: ModeProps) {
  const { view } = flow;
  switch (view.kind) {
    case 'ready':
      return <ReadyView mode={mode} flow={flow} />;
    case 'unusable':
      return <ProblemView titleKey="linkPage.unusableTitle" messageKey={view.messageKey} />;
    case 'error':
      return <ProblemView titleKey="linkPage.errorTitle" messageKey={view.messageKey} />;
    case 'done':
      return <DoneView mode={mode} />;
    default:
      return <LoadingNotice />;
  }
}

/** The page behind a mailed e-mail change link: explain, then one button. */
export default function EmailChangeLinkPage({ mode }: { mode: EmailChangeLinkMode }) {
  const flow = useEmailChangeLink(mode);
  return (
    <AuthLinkShell>
      <LinkView mode={mode} flow={flow} />
    </AuthLinkShell>
  );
}
