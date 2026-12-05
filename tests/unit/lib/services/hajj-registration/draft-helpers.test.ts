import { describe, expect, it } from 'vitest';

import {
  hajjDraftDocumentPath,
  isOwnDraftDocumentPath,
} from '@/lib/services/hajj-registration/draft-paths';
import {
  createDraftToken,
  draftExpiryFrom,
  HAJJ_DRAFT_TOKEN_PATTERN,
  hashDraftToken,
  matchesDraftToken,
} from '@/lib/services/hajj-registration/draft-token';
import { mapCreateRegistrationError } from '@/lib/services/hajj-registration/rpc-error-mapping';

// Card #683: draft tokens, draft paths and the mapping of rpc_create_hajj_registration errors.

const DRAFT = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const OTHER_DRAFT = '11111111-2222-4333-8444-555555555555';

describe('draft token', () => {
  it('is 48 hex characters, stored only as its sha256', () => {
    const { token, tokenHash } = createDraftToken();
    expect(token).toMatch(HAJJ_DRAFT_TOKEN_PATTERN);
    expect(tokenHash).toBe(hashDraftToken(token));
    expect(tokenHash).not.toContain(token);
  });

  it('matches only its own hash', () => {
    const { token, tokenHash } = createDraftToken();
    expect(matchesDraftToken(token, tokenHash)).toBe(true);
    expect(matchesDraftToken(createDraftToken().token, tokenHash)).toBe(false);
    expect(matchesDraftToken(token, 'short')).toBe(false);
  });

  it('expires 24 hours after creation', () => {
    expect(draftExpiryFrom(new Date('2026-12-05T10:00:00Z'))).toBe('2026-12-06T10:00:00.000Z');
  });
});

describe('draft paths', () => {
  it('puts a document under drafts/hajj/<draft>/<person>/', () => {
    const path = hajjDraftDocumentPath({
      draftId: DRAFT,
      personKey: 0,
      kind: 'pasfoto',
      timestamp: 17,
    });
    expect(path).toBe(`drafts/hajj/${DRAFT}/0/pasfoto_17.png`);
    expect(isOwnDraftDocumentPath(path, DRAFT, 'pasfoto')).toBe(true);
  });

  it('accepts only the main booker folder of the draft', () => {
    expect(isOwnDraftDocumentPath(`drafts/hajj/${DRAFT}/1/pasfoto_17.png`, DRAFT, 'pasfoto')).toBe(
      false,
    );
  });

  it('refuses another draft, another kind and path tricks', () => {
    const path = hajjDraftDocumentPath({
      draftId: DRAFT,
      personKey: 0,
      kind: 'passport',
      timestamp: 1,
    });
    expect(isOwnDraftDocumentPath(path, OTHER_DRAFT, 'passport')).toBe(false);
    expect(isOwnDraftDocumentPath(path, DRAFT, 'pasfoto')).toBe(false);
    expect(
      isOwnDraftDocumentPath(
        `drafts/hajj/${DRAFT}/0/../../${OTHER_DRAFT}/0/passport_1.jpg`,
        DRAFT,
        'passport',
      ),
    ).toBe(false);
    expect(isOwnDraftDocumentPath(`pilgrims/x/${DRAFT}/0/passport_1.jpg`, DRAFT, 'passport')).toBe(
      false,
    );
  });
});

describe('mapCreateRegistrationError', () => {
  it.each([
    ['DUPLICATE_PASSPORT', 'duplicate'],
    ['DUPLICATE_NUSUK_EMAIL', 'duplicate'],
    ['DRAFT_ALREADY_USED', 'duplicate'],
    ['DRAFT_NOT_FOUND', 'draft_expired'],
    ['INVALID_PAYLOAD', 'invalid'],
    ['INVALID_DOCUMENT_PATH', 'invalid'],
    ['SEASON_NOT_FOUND', 'not_found'],
    ['duplicate key value violates unique constraint', 'failed'],
  ])('maps %s to %s', (message, outcome) => {
    expect(mapCreateRegistrationError(message)).toBe(outcome);
  });
});
