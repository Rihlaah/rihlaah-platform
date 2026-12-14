'use server';

import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { createGuide as createGuideService } from '@/lib/services/guide/guide-creation-orchestrator';
import { localizeGuideMessage } from '@/lib/services/guide/guide-messages';

/** Creates a guide; the answer is in the language of the request (card #703). */
export async function createGuide(organizationId: string, formData: Record<string, unknown>) {
  const result = await createGuideService(
    organizationId,
    formData as Parameters<typeof createGuideService>[1],
  );
  const translators = {
    messages: await getRequestTranslator('trips.guides.serverMessages'),
    profileErrors: await getRequestTranslator('trips.guides.profileErrors'),
  };
  return { ...result, message: localizeGuideMessage(result.message, translators) };
}
