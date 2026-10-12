import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';

interface DbUserRow {
  id: string;
  role: string[];
  organization_id: string;
}

let authUser: { id: string } | null = null;
let dbUser: DbUserRow | null = null;
let actingContext: ActingContext = { kind: 'organizer', roles: ['organizer'] };

vi.mock('@/lib/auth/acting-context', async (importOriginal) => ({
  ...(await importOriginal<typeof ActingContextModule>()),
  resolveActingContext: async () => actingContext,
}));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: authUser }, error: null })),
    },
  })),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    from: (table: string) => {
      if (table !== 'users') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () =>
              dbUser ? { data: dbUser, error: null } : { data: null, error: { message: 'no row' } },
          }),
        }),
      };
    },
  })),
}));

const findAuthUserByEmailMock = vi.fn();
const createAuthUserMock = vi.fn();

vi.mock('@/lib/services/guide/auth-user-finder', () => ({
  findAuthUserByEmail: findAuthUserByEmailMock,
  createAuthUser: createAuthUserMock,
}));

const upsertUserRecordMock = vi.fn();
const upsertGuideRecordMock = vi.fn();

vi.mock('@/lib/services/guide/guide-profile-creator', () => ({
  upsertUserRecord: upsertUserRecordMock,
  upsertGuideRecord: upsertGuideRecordMock,
}));

const sendGuideEmailMock = vi.fn();

vi.mock('@/lib/services/guide/guide-email-handler', () => ({
  sendGuideEmail: sendGuideEmailMock,
}));

const ORG_ID = 'org-1';
const CALLER_AUTH_ID = 'auth-organizer-1';

beforeEach(() => {
  authUser = { id: CALLER_AUTH_ID };
  dbUser = { id: 'db-user-organizer-1', role: ['organizer'], organization_id: ORG_ID };
  actingContext = { kind: 'organizer', roles: ['organizer'] };

  findAuthUserByEmailMock.mockReset();
  createAuthUserMock.mockReset();
  upsertUserRecordMock.mockReset();
  upsertGuideRecordMock.mockReset();
  sendGuideEmailMock.mockReset();

  upsertUserRecordMock.mockResolvedValue('db-user-new-guide');
  upsertGuideRecordMock.mockResolvedValue('guide-record-1');
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-05: createGuide activation flow for a new email', () => {
  it('creates a new auth user and requests the activation email', async () => {
    findAuthUserByEmailMock.mockResolvedValue({
      authUserId: null,
      isNewUser: true,
      shouldSendActivation: true,
    });
    createAuthUserMock.mockResolvedValue('new-auth-user-id');
    sendGuideEmailMock.mockResolvedValue('Begeleider aangemaakt en activatiemail verstuurd.');

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'nieuwe-gids@regression.rihlaah.com',
      first_name: 'Test',
      last_name: 'Gids',
    });

    expect(result.success).toBe(true);
    expect(result.guideId).toBe('guide-record-1');
    expect(createAuthUserMock).toHaveBeenCalledWith('nieuwe-gids@regression.rihlaah.com');
    expect(upsertGuideRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ authUserId: 'new-auth-user-id', organizationId: ORG_ID }),
    );
    expect(sendGuideEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ shouldSendActivation: true }),
    );
  });

  it('reuses an existing, already-activated auth user without sending an activation mail', async () => {
    findAuthUserByEmailMock.mockResolvedValue({
      authUserId: 'existing-auth-user-id',
      isNewUser: false,
      shouldSendActivation: false,
    });
    sendGuideEmailMock.mockResolvedValue('Begeleider toegevoegd en geïnformeerd per e-mail.');

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'bestaande-gids@regression.rihlaah.com',
      first_name: 'Bestaand',
      last_name: 'Gids',
    });

    expect(result.success).toBe(true);
    expect(createAuthUserMock).not.toHaveBeenCalled();
    expect(upsertGuideRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ createdByUserId: 'db-user-organizer-1' }),
    );
    expect(sendGuideEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ shouldSendActivation: false }),
    );
  });

  it('refuses when the caller is not an organizer', async () => {
    dbUser = { id: 'db-user-pilgrim-1', role: ['pilgrim'], organization_id: ORG_ID };

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'x@regression.rihlaah.com',
      first_name: 'X',
      last_name: 'Y',
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain('Alleen organisatoren');
    expect(upsertGuideRecordMock).not.toHaveBeenCalled();
  });

  // Card #281: an admin without an org grant gets nothing on the platform.
  it.each([[['admin']], [['admin', 'organizer']]])('refuses a %j caller', async (role) => {
    actingContext = { kind: 'admin-no-grant' };
    dbUser = { id: 'db-user-admin-1', role, organization_id: ORG_ID };

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'x@regression.rihlaah.com',
      first_name: 'X',
      last_name: 'Y',
    });

    expect(result.success).toBe(false);
    expect(upsertGuideRecordMock).not.toHaveBeenCalled();
  });

  it('refuses an organizer adding a guide to another organization', async () => {
    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide('another-org', {
      email: 'x@regression.rihlaah.com',
      first_name: 'X',
      last_name: 'Y',
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain('eigen organisatie');
    expect(upsertGuideRecordMock).not.toHaveBeenCalled();
  });

  it('lets an admin add a guide to the org it acts for, with no stored creator', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'admin-db-1' };
    findAuthUserByEmailMock.mockResolvedValue({
      authUserId: 'existing-auth-user-id',
      isNewUser: false,
      shouldSendActivation: false,
    });
    sendGuideEmailMock.mockResolvedValue('ok');

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'x@regression.rihlaah.com',
      first_name: 'X',
      last_name: 'Y',
    });

    expect(result.success).toBe(true);
    expect(upsertGuideRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ createdByUserId: null, organizationId: ORG_ID }),
    );
    expect(upsertUserRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ createdByUserId: null }),
    );
  });

  it('refuses an admin adding a guide outside the org it acts for', async () => {
    actingContext = { kind: 'admin-as-org', organizationId: ORG_ID, adminUserId: 'admin-db-1' };

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide('another-org', {
      email: 'x@regression.rihlaah.com',
      first_name: 'X',
      last_name: 'Y',
    });

    expect(result.success).toBe(false);
    expect(upsertGuideRecordMock).not.toHaveBeenCalled();
  });
});
