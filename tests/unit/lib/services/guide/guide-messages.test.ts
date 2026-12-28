import { describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { GUIDE_ADDED_MESSAGE } from '@/lib/services/guide/guide-email-handler';
import { GUIDE_MESSAGES, localizeGuideMessage } from '@/lib/services/guide/guide-messages';

// Card #703: the guide-service answers are Dutch constants tied to the nl
// catalog and shown in the language of the request.

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn() }));
vi.mock('@/lib/email', () => ({}));
vi.mock('@/lib/services/auth/account-activation-service', () => ({}));
vi.mock('@/lib/services/branding/branding-service', () => ({}));

const { GuideIsLeadGuideError } = await import('@/lib/services/guide/guide-manage-service');

describe('guide messages', () => {
  it('keeps the Dutch texts', () => {
    expect(GUIDE_MESSAGES.notAuthorized).toBe('Niet geautoriseerd. Log opnieuw in.');
    expect(GUIDE_ADDED_MESSAGE).toBe(
      'Begeleider toegevoegd. Er is een e-mail verstuurd naar het opgegeven adres.',
    );
  });

  it('answers in the language of the translator and leaves a raw error alone', async () => {
    const translators = {
      messages: await translatorFor('en', 'trips.guides.serverMessages'),
      profileErrors: await translatorFor('en', 'trips.guides.profileErrors'),
    };
    expect(localizeGuideMessage(GUIDE_MESSAGES.onlyOrganizers, translators)).toBe(
      'Only organizers can add guides.',
    );
    expect(localizeGuideMessage('duplicate key value', translators)).toBe('duplicate key value');
    expect(localizeGuideMessage('Fout bij aanmaken begeleider: duplicate key', translators)).toBe(
      'Error creating the guide: duplicate key',
    );
  });

  it('words the lead-guide refusal in each language, with a fallback for an unnamed trip', async () => {
    const error = new GuideIsLeadGuideError(['Umrah Juni', null]);
    const english = await translatorFor('en', 'trips.guides.serverMessages');
    expect(error.publicMessageIn(english)).toBe(
      'This guide is the lead guide of Umrah Juni, a trip. Assign another lead guide first.',
    );
    expect(error.publicMessage).toBe(
      'Deze begeleider is hoofdbegeleider van Umrah Juni, een reis. Wijs eerst een andere hoofdbegeleider aan.',
    );
  });
});
