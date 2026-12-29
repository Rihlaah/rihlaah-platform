// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import {
  setCurrentOrganizationId,
  withSelectedOrganization,
} from '@/lib/storage/organization-storage';

const FUNCTION_URL = 'http://127.0.0.1:9/functions/v1/cancel-booking';

describe('withSelectedOrganization', () => {
  afterEach(() => localStorage.clear());

  it('adds the organization this tab works in', () => {
    setCurrentOrganizationId('org-a');
    expect(withSelectedOrganization(FUNCTION_URL)).toBe(`${FUNCTION_URL}?organization_id=org-a`);
  });

  it('keeps an existing query', () => {
    setCurrentOrganizationId('org-b');
    expect(withSelectedOrganization(`${FUNCTION_URL}?trip_id=t1`)).toBe(
      `${FUNCTION_URL}?trip_id=t1&organization_id=org-b`,
    );
  });

  it('leaves the URL alone when the tab has no organization', () => {
    expect(withSelectedOrganization(FUNCTION_URL)).toBe(FUNCTION_URL);
  });
});
