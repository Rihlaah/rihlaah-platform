'use server';

import { createGuide as createGuideService } from '@/lib/services/guide/guide-creation-orchestrator';

export async function createGuide(organizationId: string, formData: Record<string, unknown>) {
  return createGuideService(organizationId, formData as Parameters<typeof createGuideService>[1]);
}
