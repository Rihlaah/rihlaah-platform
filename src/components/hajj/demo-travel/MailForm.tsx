'use client';

// A form with only an e-mail address: the link for another device, and the price updates.

import { type FormEvent, useEffect, useRef, useState } from 'react';

import { isEmail } from '@/lib/services/hajj-demo-travel/hajj-form-values';

import { HajjIcon } from './HajjIcon';

import type { HajjResult } from '@/lib/services/hajj-demo-travel/hajj-page-types';

interface MailFormProps {
  id: string;
  buttonLabel: string;
  buttonClassName: string;
  sentText: string;
  onSend: (email: string) => Promise<HajjResult>;
}

function SentLine({ text, onAgain }: { text: string; onAgain: () => void }) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => line.current?.focus(), []);
  return (
    <p className="x-sent" tabIndex={-1} ref={line}>
      <HajjIcon name="check" />
      <span>
        <strong>{text}</strong>{' '}
        <button type="button" className="btn-text btn-text--sm" onClick={onAgain}>
          Ander e-mailadres
        </button>
      </span>
    </p>
  );
}

function useMailForm(onSend: MailFormProps['onSend']) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'open' | 'sending' | 'sent'>('open');

  const send = async () => {
    if (!isEmail(email)) {
      setError('Vul een geldig e-mailadres in.');
      return;
    }
    setError(null);
    setStatus('sending');
    const result = await onSend(email.trim());
    setStatus(result.ok ? 'sent' : 'open');
    if (!result.ok) {
      setError(result.message);
    }
  };
  const again = () => {
    setEmail('');
    setStatus('open');
  };
  return { email, setEmail, error, status, send, again };
}

export function MailForm({ id, buttonLabel, buttonClassName, sentText, onSend }: MailFormProps) {
  const { email, setEmail, error, status, send, again } = useMailForm(onSend);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    document.getElementById(id)?.focus();
    void send();
  };
  if (status === 'sent') {
    return <SentLine text={sentText} onAgain={again} />;
  }
  return (
    <form className="x-mail" noValidate onSubmit={onSubmit}>
      <div>
        <label className={error ? 'field field--error' : 'field'}>
          <span className="field__label">E-mailadres</span>
          <input
            className="field__input"
            type="email"
            id={id}
            autoComplete="email"
            placeholder="Voer je e-mailadres in"
            value={email}
            aria-invalid={!!error}
            aria-describedby={`${id}-e`}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <p className="field__message" id={`${id}-e`} hidden={!error}>
          <HajjIcon name="alert" />
          <span>{error}</span>
        </p>
      </div>
      <button className={buttonClassName} type="submit" disabled={status === 'sending'}>
        {buttonLabel}
      </button>
    </form>
  );
}
