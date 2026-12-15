import { describe, expect, it } from 'vitest';

import { contactReasonLabel } from '@/components/modals/NoteFormFields';

// Card #703: a stored contact reason is shown as its translated label; a value
// the list does not know is shown as stored.
const translate = (key: string) => `[${key}]`;

describe('contactReasonLabel', () => {
  it('translates a stored Dutch reason', () => {
    expect(contactReasonLabel('Visum of documenten', translate)).toBe('[reason.visaDocuments]');
  });

  it('shows an unknown stored value as stored', () => {
    expect(contactReasonLabel('Iets anders', translate)).toBe('Iets anders');
  });
});
