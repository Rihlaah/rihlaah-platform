import type { HajjDocumentRequirement, StoredHajjDocumentRequirement } from '@/lib/types/hajj';

// Card #861: the photos of a registration are never required, on the page of no organization. A
// season stored before this card may still say `required`; it counts as `optional`.

export function documentRequirementOf(
  stored: StoredHajjDocumentRequirement,
): HajjDocumentRequirement {
  return stored === 'hidden' ? 'hidden' : 'optional';
}
