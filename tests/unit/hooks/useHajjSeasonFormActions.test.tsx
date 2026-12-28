// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { useHajjSeasonFormActions } from '@/hooks/useHajjSeasonFormActions';

import { intlRenderers } from '../../stubs/intl-render';

import type { HajjSeasonFormValues } from '@/lib/services/hajj-seasons/hajj-season-types';

const { renderHook } = intlRenderers();

// Card #683: a conflict that names a field is shown at that field only, not again above the form.

const mocks = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/queries/useHajjSeasons', () => ({
  useCreateHajjSeason: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateHajjSeason: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useChangeHajjSeasonStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const VALUES = {} as HajjSeasonFormValues;

beforeEach(() => {
  mocks.create.mockReset();
});

describe('useHajjSeasonFormActions', () => {
  it('keeps the message at the field and sets no form message for a field conflict', async () => {
    const message = 'Deze organisatie heeft al een seizoen voor dit Hijri-jaar.';
    mocks.create.mockRejectedValue(new HajjSeasonApiError(409, message, { hijriYear: [message] }));
    const { result } = renderHook(() => useHajjSeasonFormActions(null));

    await act(async () => result.current.save(VALUES));

    expect(result.current.fieldErrors).toEqual({ hijriYear: [message] });
    expect(result.current.formError).toBeNull();
  });

  it('shows a form message when no field is named', async () => {
    mocks.create.mockRejectedValue(new HajjSeasonApiError(500));
    const { result } = renderHook(() => useHajjSeasonFormActions(null));

    await act(async () => result.current.save(VALUES));

    expect(result.current.formError).toBe('Er is iets misgegaan. Probeer het later opnieuw.');
  });
});
