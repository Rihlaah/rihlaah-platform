'use client';

import { useEffect, useMemo, useRef } from 'react';

import { potentialContentOf } from '@/lib/services/hajj-potential-capture/potential-content';
import {
  PotentialSender,
  type PotentialTransport,
} from '@/lib/services/hajj-potential-capture/potential-sender';

// Card #860: keeps the potential of this visitor on the server equal to the form. The same file is
// used on demotravel.nl: change both.

interface HajjPotentialSenderInput {
  storageKey: string;
  /** Null when nothing may be saved (a preview, a closed registration). Must be stable. */
  transport: PotentialTransport | null;
  /** The body the registration request would have now. */
  registration: Record<string, unknown>;
  /** The form was read back from this device: what it holds from here on is the visitor's work. */
  isRestored: boolean;
}

export function useHajjPotentialSender(input: HajjPotentialSenderInput): PotentialSender | null {
  const { storageKey, transport, registration, isRestored } = input;
  const sender = useMemo(
    () => (transport ? new PotentialSender(storageKey, transport) : null),
    [storageKey, transport],
  );
  const started = useRef<PotentialSender | null>(null);

  useEffect(() => sender?.listen(), [sender]);

  // After every render: the sender itself ignores a form that did not change.
  useEffect(() => {
    if (!sender || !isRestored) {
      return;
    }
    const content = potentialContentOf(registration);
    if (started.current === sender) {
      sender.change(content);
    } else {
      started.current = sender;
      sender.start(content);
    }
  });

  return sender;
}
