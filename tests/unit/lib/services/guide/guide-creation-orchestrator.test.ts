import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ActingContextModule from '@/lib/auth/acting-context';
import type { ActingContext } from '@/lib/auth/acting-context';
import type * as ProvisionAccountModule from '@/lib/auth/provision-account';
import type * as GuideEmailHandlerModule from '@/lib/services/guide/guide-email-handler';

interface DbUserRow {
  login_app_id: string | null;
  status: string;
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
          eq: async () => ({ data: dbUser ? [dbUser] : [], error: null }),
        }),
      };
    },
  })),
}));

const provisionAccountMock = vi.fn();

vi.mock('@/lib/auth/provision-account', async (importOriginal) => ({
  ...(await importOriginal<typeof ProvisionAccountModule>()),
  provisionAccount: provisionAccountMock,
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
const HTTP_INTERNAL_ERROR = 500;
const CALLER_AUTH_ID = 'auth-organizer-1';

beforeEach(() => {
  authUser = { id: CALLER_AUTH_ID };
  dbUser = {
    id: 'db-user-organizer-1',
    role: ['organizer'],
    login_app_id: null,
    status: 'active',
    organization_id: ORG_ID,
  };
  actingContext = { kind: 'organizer', roles: ['organizer'] };

  provisionAccountMock.mockReset();
  upsertUserRecordMock.mockReset();
  upsertGuideRecordMock.mockReset();
  sendGuideEmailMock.mockReset();

  upsertUserRecordMock.mockResolvedValue({ userId: 'db-user-new-guide', inserted: true });
  upsertGuideRecordMock.mockResolvedValue('guide-record-1');
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-05: createGuide activation flow for a new email', () => {
  it('creates a new auth user and requests the activation email', async () => {
    provisionAccountMock.mockResolvedValue({
      authUserId: 'new-auth-user-id',
      created: true,
      neverSignedIn: true,
    });
    sendGuideEmailMock.mockResolvedValue('ok');

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'nieuwe-gids@regression.rihlaah.com',
      first_name: 'Test',
      last_name: 'Gids',
    });

    expect(result.success).toBe(true);
    expect(result.guideId).toBe('guide-record-1');
    expect(provisionAccountMock).toHaveBeenCalledWith({
      email: 'nieuwe-gids@regression.rihlaah.com',
      organizationId: ORG_ID,
      role: 'guide',
      actorAuthUserId: CALLER_AUTH_ID,
      notifyExistingOwner: false,
    });
    expect(upsertGuideRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ authUserId: 'new-auth-user-id', organizationId: ORG_ID }),
    );
    expect(sendGuideEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ shouldSendActivation: true }),
    );
  });

  it('reuses an existing, already-activated auth user without sending an activation mail', async () => {
    provisionAccountMock.mockResolvedValue({
      authUserId: 'existing-auth-user-id',
      created: false,
      neverSignedIn: false,
    });
    sendGuideEmailMock.mockResolvedValue('ok');

    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, {
      email: 'bestaande-gids@regression.rihlaah.com',
      first_name: 'Bestaand',
      last_name: 'Gids',
    });

    expect(result.success).toBe(true);
    expect(upsertUserRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ authUserId: 'existing-auth-user-id' }),
    );
    expect(upsertGuideRecordMock).toHaveBeenCalledWith(
      expect.objectContaining({ createdByUserId: 'db-user-organizer-1' }),
    );
    expect(sendGuideEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ shouldSendActivation: false }),
    );
  });

  it('refuses when the caller is not an organizer', async () => {
    dbUser = {
      id: 'db-user-pilgrim-1',
      role: ['pilgrim'],
      login_app_id: null,
      status: 'active',
      organization_id: ORG_ID,
    };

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
    dbUser = {
      id: 'db-user-admin-1',
      role,
      organization_id: ORG_ID,
      login_app_id: null,
      status: 'active',
    };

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
    provisionAccountMock.mockResolvedValue({
      authUserId: 'existing-auth-user-id',
      created: false,
      neverSignedIn: false,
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

describe('Card #587: guide creation does not reveal whether the address had a login', () => {
  async function createWith(account: { created: boolean; neverSignedIn: boolean }) {
    provisionAccountMock.mockResolvedValue({ authUserId: 'auth-x', ...account });
    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');
    return createGuide(ORG_ID, {
      email: 'gids@regression.rihlaah.com',
      first_name: 'G',
      last_name: 'D',
    });
  }

  it('answers the same for a new and an existing login', async () => {
    const actual = await vi.importActual<typeof GuideEmailHandlerModule>(
      '@/lib/services/guide/guide-email-handler',
    );
    sendGuideEmailMock.mockResolvedValue(actual.GUIDE_ADDED_MESSAGE);

    const created = await createWith({ created: true, neverSignedIn: true });
    const existing = await createWith({ created: false, neverSignedIn: false });

    expect(existing).toEqual(created);
  });

  it('never surfaces the backend error text', async () => {
    const { ProvisionAccountError } = await import('@/lib/auth/provision-account');
    provisionAccountMock.mockRejectedValue(
      new ProvisionAccountError(HTTP_INTERNAL_ERROR, 'internal_error'),
    );
    const { createGuide } = await import('@/lib/services/guide/guide-creation-orchestrator');

    const result = await createGuide(ORG_ID, { email: 'g@x.nl', first_name: 'G', last_name: 'D' });

    expect(result.success).toBe(false);
    expect(result.message).not.toContain('provision-account');
    expect(result.message).toContain('kon niet worden aangemaakt');
  });
});
