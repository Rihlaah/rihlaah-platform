import { describe, expect, it, vi } from 'vitest';

import type { Pilgrim } from '@/lib/types';

import { buildCombinedReasons } from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management';

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const AMINA = { id: 'p1', first_name: 'Amina' } as Pilgrim;
const BILAL = { id: 'p2', first_name: 'Bilal' } as Pilgrim;
const GENDER_SENTENCE = 'Geen kamer voor vrouwen beschikbaar.';

describe('buildCombinedReasons', () => {
  it('shows the stored Dutch reason under an unplaced pilgrim', () => {
    const reasons = buildCombinedReasons({
      unassigned: [AMINA],
      persistentReasons: [{ pilgrim_id: 'p1', reason: GENDER_SENTENCE, pilgrim: AMINA }],
      manualRemovalLog: [],
      hasExistingAssignments: true,
    });
    expect(reasons).toEqual([{ pilgrim: AMINA, reason: GENDER_SENTENCE }]);
  });

  it('drops a stored reason once the pilgrim has a room', () => {
    const reasons = buildCombinedReasons({
      unassigned: [],
      persistentReasons: [{ pilgrim_id: 'p2', reason: GENDER_SENTENCE, pilgrim: BILAL }],
      manualRemovalLog: [],
      hasExistingAssignments: true,
    });
    expect(reasons).toEqual([]);
  });

  it('marks the generated fallback so the screen can translate it', () => {
    const reasons = buildCombinedReasons({
      unassigned: [AMINA],
      persistentReasons: [],
      manualRemovalLog: [],
      hasExistingAssignments: true,
    });
    expect(reasons).toEqual([
      { pilgrim: AMINA, reason: 'Niet toegewezen', reasonCode: 'not_assigned' },
    ]);
  });
});
