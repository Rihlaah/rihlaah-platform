'use client';

import { useState } from 'react';

import { TriangleAlert } from 'lucide-react';

import StandardModal from './StandardModal';

const DOCUMENT_WINDOW_NOTICE = 'Je blijft daarna 60 minuten ingelogd voor paspoorten en visa.';

export type ReauthAction = 'view' | 'download' | 'change-email';

interface ReauthCopy {
  instruction: string;
  submitLabel: string;
  notice?: string;
}

const ACTION_COPY: Record<ReauthAction, ReauthCopy> = {
  view: {
    instruction: 'Voer je wachtwoord in om dit document te bekijken.',
    submitLabel: 'Bekijken',
    notice: DOCUMENT_WINDOW_NOTICE,
  },
  download: {
    instruction: 'Voer je wachtwoord in om dit document te downloaden.',
    submitLabel: 'Downloaden',
    notice: DOCUMENT_WINDOW_NOTICE,
  },
  'change-email': {
    instruction: 'Voer je eigen wachtwoord in om het inlog-e-mailadres te wijzigen.',
    submitLabel: 'E-mailadres wijzigen',
    notice:
      'Na de wijziging wordt deze persoon overal uitgelogd en krijgen beide adressen een melding.',
  },
};

interface ReauthDialogProps {
  action?: ReauthAction;
  isOpen: boolean;
  isVerifying: boolean;
  errorMessage: string | null;
  onSubmit: (password: string) => void;
  onClose: () => void;
}

function ReauthErrorNotice({ message }: { message: string }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-left">
      <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
      <p className="text-red-800">{message}</p>
    </div>
  );
}

interface ReauthPasswordFieldProps {
  password: string;
  isVerifying: boolean;
  onPasswordChange: (password: string) => void;
}

function ReauthPasswordField({
  password,
  isVerifying,
  onPasswordChange,
}: ReauthPasswordFieldProps) {
  return (
    <>
      <label htmlFor="reauth-password" className="mb-2 block font-medium text-gray-700">
        Wachtwoord
      </label>
      <input
        id="reauth-password"
        type="password"
        value={password}
        onChange={(event) => onPasswordChange(event.target.value)}
        placeholder="Wachtwoord"
        autoComplete="current-password"
        autoFocus
        required
        disabled={isVerifying}
        className="mb-8 w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
      />
    </>
  );
}

interface ReauthActionsProps {
  submitLabel: string;
  isVerifying: boolean;
  isSubmitDisabled: boolean;
  onCancel: () => void;
}

function ReauthActions({
  submitLabel,
  isVerifying,
  isSubmitDisabled,
  onCancel,
}: ReauthActionsProps) {
  return (
    <div className="flex justify-center space-x-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={isVerifying}
        className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
      >
        Annuleren
      </button>
      <button
        type="submit"
        disabled={isSubmitDisabled}
        className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:opacity-50"
      >
        {isVerifying ? 'Bezig...' : submitLabel}
      </button>
    </div>
  );
}

interface ReauthPasswordFormProps {
  action: ReauthAction;
  isVerifying: boolean;
  errorMessage: string | null;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

/**
 * Mounted only while the modal is open, so the password field is discarded
 * (and never re-shown) the moment the modal closes.
 */
function ReauthPasswordForm({
  action,
  isVerifying,
  errorMessage,
  onSubmit,
  onCancel,
}: ReauthPasswordFormProps) {
  const [password, setPassword] = useState('');

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(password);
      }}
    >
      <p className="mb-2 text-center text-gray-700">{ACTION_COPY[action].instruction}</p>
      <p className="mb-6 text-center text-sm text-gray-600">{ACTION_COPY[action].notice}</p>

      {errorMessage && <ReauthErrorNotice message={errorMessage} />}

      <ReauthPasswordField
        password={password}
        isVerifying={isVerifying}
        onPasswordChange={setPassword}
      />

      <ReauthActions
        submitLabel={ACTION_COPY[action].submitLabel}
        isVerifying={isVerifying}
        isSubmitDisabled={isVerifying || password.length === 0}
        onCancel={onCancel}
      />
    </form>
  );
}

/**
 * Asks the actor's own password for a sensitive action and hands it to the
 * caller once; it is never stored, cached or logged. Used before an encrypted
 * document is opened (cards #157, #607: only when the server-side 60-minute
 * window does not cover it) and before an organizer changes someone's login
 * e-mail address (card #587), where the password travels in the same request.
 */
export default function ReauthDialog({
  action = 'view',
  isOpen,
  isVerifying,
  errorMessage,
  onSubmit,
  onClose,
}: ReauthDialogProps) {
  return (
    <StandardModal
      isOpen={isOpen}
      title="Bevestig je identiteit"
      onClose={onClose}
      showCloseButton={false}
      maxWidth="md"
    >
      <ReauthPasswordForm
        action={action}
        isVerifying={isVerifying}
        errorMessage={errorMessage}
        onSubmit={onSubmit}
        onCancel={onClose}
      />
    </StandardModal>
  );
}
