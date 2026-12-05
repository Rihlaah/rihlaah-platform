'use client';

import {
  type EmailChangeLinkFlow,
  type EmailChangeLinkMode,
  useEmailChangeLink,
} from '@/hooks/useEmailChangeLink';

import { FormErrorBanner, PrimaryButton } from './AuthFormParts';
import { AuthLinkShell, LinkNotice, LinkPageLink, LoadingNotice } from './AuthLinkShell';

interface ModeCopy {
  title: string;
  explanation: string;
  button: string;
  busyButton: string;
  doneTitle: string;
  doneText: string;
}

const COPY: Record<EmailChangeLinkMode, ModeCopy> = {
  confirm: {
    title: 'E-mailadres bevestigen',
    explanation:
      'Je hebt gevraagd om het e-mailadres van je Rihlaah-account te wijzigen. Bevestig dat je voortaan met dit nieuwe e-mailadres wilt inloggen. Je wordt daarna overal uitgelogd.',
    button: 'E-mailadres bevestigen',
    busyButton: 'Bezig...',
    doneTitle: 'E-mailadres gewijzigd',
    doneText:
      'Je e-mailadres is gewijzigd en je bent overal uitgelogd. Log opnieuw in met je nieuwe e-mailadres.',
  },
  cancel: {
    title: 'Wijziging ongedaan maken',
    explanation:
      'Het e-mailadres van je Rihlaah-account is gewijzigd. Was jij dat niet, of wil je je oude e-mailadres terug? Maak de wijziging dan ongedaan. Je wordt daarna overal uitgelogd.',
    button: 'Wijziging ongedaan maken',
    busyButton: 'Bezig...',
    doneTitle: 'Wijziging ongedaan gemaakt',
    doneText:
      'Je oude e-mailadres is terug en je bent overal uitgelogd. Log opnieuw in met je oude e-mailadres. Was jij dit niet? Vraag dan ook een nieuw wachtwoord aan.',
  },
};

function ReadyView({ copy, flow }: { copy: ModeCopy; flow: EmailChangeLinkFlow }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">{copy.title}</h1>
      <p className="text-sm text-gray-600">{copy.explanation}</p>
      {flow.pressError && <FormErrorBanner message={flow.pressError} />}
      <PrimaryButton type="button" disabled={flow.pressing} onClick={() => void flow.press()}>
        {flow.pressing ? copy.busyButton : copy.button}
      </PrimaryButton>
    </div>
  );
}

function ProblemView({ title, message }: { title: string; message: string }) {
  return (
    <>
      <LinkNotice tone="error" title={title}>
        <p>{message}</p>
      </LinkNotice>
      <LinkPageLink href="/login">Naar inloggen</LinkPageLink>
    </>
  );
}

function DoneView({ copy }: { copy: ModeCopy }) {
  return (
    <>
      <LinkNotice tone="success" title={copy.doneTitle}>
        <p>{copy.doneText}</p>
      </LinkNotice>
      <LinkPageLink href="/login">Naar inloggen</LinkPageLink>
    </>
  );
}

function LinkView({ copy, flow }: { copy: ModeCopy; flow: EmailChangeLinkFlow }) {
  const { view } = flow;
  switch (view.kind) {
    case 'ready':
      return <ReadyView copy={copy} flow={flow} />;
    case 'unusable':
      return <ProblemView title="Deze link werkt niet meer" message={view.message} />;
    case 'error':
      return <ProblemView title="Er ging iets mis" message={view.message} />;
    case 'done':
      return <DoneView copy={copy} />;
    default:
      return <LoadingNotice />;
  }
}

/** The page behind a mailed e-mail change link: explain, then one button. */
export default function EmailChangeLinkPage({ mode }: { mode: EmailChangeLinkMode }) {
  const flow = useEmailChangeLink(mode);
  return (
    <AuthLinkShell>
      <LinkView copy={COPY[mode]} flow={flow} />
    </AuthLinkShell>
  );
}
