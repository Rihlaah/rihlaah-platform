// Card #817: an in-memory `users` / `guides` / `pilgrims` store with the backend
// rules that decide which row a login gets: provision-account picks the app from
// the company and the role, `login_app_id` follows the login, the unique index is
// (organization, lower(email), app), and an app login never holds a platform role.

export type Row = Record<string, unknown>;
type Failure = { code: string; message: string; details?: string };
type Answer = { data: unknown; error: Failure | null };
type Test = (row: Row) => boolean;
type Role = 'organizer' | 'guide' | 'pilgrim' | 'marketer' | 'app_organizer';
/** Roles that live in the app of a company with its own app. */
const APP_ROLES: readonly Role[] = ['guide', 'pilgrim', 'app_organizer'];

const RIHLAAH = 'rihlaah';
const PLATFORM_ROLES = ['organizer', 'marketer', 'admin'];
const APP_PEOPLE_TABLES = ['users', 'guides', 'pilgrims'];

export interface TwoLoginDb {
  tables: Record<string, Row[]>;
  deletedLogins: string[];
  rpcCalls: { name: string; args: Row }[];
  /** The backend's refusal of a disabled app, on new or changed users, guides and pilgrims rows. */
  appDisabled: boolean;
  /** Another refusal of the database on new or changed users, guides and pilgrims rows. */
  peopleRefusal: Failure | null;
  /** Makes the next insert into this table fail. */
  failInsertInto: string | null;
  /** Makes every read of this table fail. */
  failSelectFrom: string | null;
  /** Makes only the next read of this table fail. */
  failNextSelectFrom: string | null;
  /** Makes every update of this table fail. */
  failUpdateOf: string | null;
  /** Runs once before the next update or delete: another request getting in between. */
  beforeNextWrite: (() => void) | null;
  /** Registers an existing login and returns its id. */
  addLogin: (appId: string, email: string) => string;
  provision: (input: { email: string; organizationId: string; role: Role }) => Promise<{
    authUserId: string;
    appId: string;
    created: boolean;
    neverSignedIn: boolean;
  }>;
  users: (organizationId: string) => Row[];
  client: { from: (table: string) => unknown; rpc: unknown; auth: unknown };
}

function likeToExact(pattern: string): string {
  return pattern.replace(/\\(.)/g, '$1').toLowerCase();
}

export function createTwoLoginDb(organizationApps: Record<string, string | null>): TwoLoginDb {
  const logins = new Map<string, string>();
  const appOfLogin = new Map<string, string>();
  let sequence = 0;
  const nextId = (prefix: string) => `${prefix}-${(sequence += 1)}`;

  function addLogin(appId: string, email: string): string {
    const id = nextId(`login-${appId}`);
    logins.set(`${appId}:${email.trim().toLowerCase()}`, id);
    appOfLogin.set(id, appId);
    return id;
  }

  function withLoginApp(table: string, row: Row): Row {
    if (table !== 'users') {
      return row;
    }
    const app = appOfLogin.get(row.auth_user_id as string) ?? RIHLAAH;
    return { ...row, login_app_id: app === RIHLAAH ? null : app };
  }

  function violation(table: string, row: Row): Failure | null {
    const app = appOfLogin.get(row.auth_user_id as string) ?? RIHLAAH;
    if (app !== RIHLAAH) {
      const roles = (row.role as string[] | undefined) ?? [];
      const wrongCompany = organizationApps[row.organization_id as string] !== app;
      if (wrongCompany || roles.some((role) => PLATFORM_ROLES.includes(role))) {
        return { code: '23514', message: 'login does not fit' };
      }
    }
    const key = (candidate: Row) =>
      JSON.stringify([
        candidate.organization_id,
        String(candidate.email).toLowerCase(),
        table === 'users' ? (candidate.login_app_id ?? RIHLAAH) : null,
      ]);
    const taken = (db.tables[table] ?? []).some(
      (other) => other.id !== row.id && row.email && other.email && key(other) === key(row),
    );
    return taken ? { code: '23505', message: 'duplicate key value' } : null;
  }

  const disabled = { code: '23514', message: 'refused', details: 'app_disabled' };

  const peopleRefusal = (table: string): Answer | null => {
    const error = db.appDisabled ? disabled : db.peopleRefusal;
    return error && APP_PEOPLE_TABLES.includes(table) ? { data: null, error } : null;
  };

  function insert(table: string, values: Row): Answer {
    const refused = peopleRefusal(table);
    if (refused) {
      return refused;
    }
    if (db.failInsertInto === table) {
      return { data: null, error: { code: '23503', message: 'insert failed' } };
    }
    const row = withLoginApp(table, { id: nextId(table), ...values });
    const error = violation(table, row);
    if (error) {
      return { data: null, error };
    }
    (db.tables[table] ??= []).push(row);
    return { data: row, error: null };
  }

  function update(table: string, matches: Row[], patch: Row): Answer {
    const refused = peopleRefusal(table);
    if (refused) {
      return refused;
    }
    if (db.failUpdateOf === table) {
      return { data: null, error: { code: '57014', message: 'update failed' } };
    }
    for (const row of matches) {
      const next = withLoginApp(table, { ...row, ...patch });
      const error = violation(table, next);
      if (error) {
        return { data: null, error };
      }
      Object.assign(row, next);
    }
    return { data: matches, error: null };
  }

  function letOtherRequestIn() {
    const other = db.beforeNextWrite;
    db.beforeNextWrite = null;
    other?.();
  }

  // Postgres compares an array column with its literal, `{a,b}`.
  const equals = (stored: unknown, value: unknown) =>
    Array.isArray(stored) ? `{${stored.join(',')}}` === value : stored === value;

  function from(table: string) {
    const tests: Test[] = [];
    let run: (() => Answer) | null = null;
    const matching = () =>
      (db.tables[table] ?? []).filter((row) => tests.every((test) => test(row)));
    const answer = (): Answer => {
      const failsOnce = db.failNextSelectFrom === table;
      if (failsOnce) {
        db.failNextSelectFrom = null;
      }
      if (failsOnce || db.failSelectFrom === table) {
        return { data: null, error: { code: '57014', message: 'select failed' } };
      }
      return run ? run() : { data: matching(), error: null };
    };
    const where = (test: Test) => {
      tests.push(test);
      return builder;
    };
    const one = (required: boolean) => async (): Promise<Answer> => {
      const { data, error } = answer();
      const rows = Array.isArray(data) ? data : [data];
      if (error) {
        return { data: null, error };
      }
      if (rows.length > 1 || (required && rows.length === 0)) {
        return { data: null, error: { code: 'PGRST116', message: `${rows.length} rows` } };
      }
      return { data: rows[0] ?? null, error: null };
    };
    const builder = {
      select: () => builder,
      order: () => builder,
      limit: (count: number) => {
        const rows = matching().slice(0, count);
        run = () => ({ data: rows, error: null });
        return builder;
      },
      eq: (column: string, value: unknown) => where((row) => equals(row[column], value)),
      neq: (column: string, value: unknown) => where((row) => row[column] !== value),
      is: (column: string, value: null) => where((row) => (row[column] ?? null) === value),
      not: (column: string, _operator: string, value: null) =>
        where((row) => (row[column] ?? null) !== value),
      in: (column: string, values: unknown[]) => where((row) => values.includes(row[column])),
      ilike: (column: string, pattern: string) =>
        where((row) => String(row[column] ?? '').toLowerCase() === likeToExact(pattern)),
      contains: (column: string, values: unknown[]) =>
        where((row) => values.every((value) => ((row[column] as unknown[]) ?? []).includes(value))),
      insert: (values: Row) => {
        const result = insert(table, values);
        run = () => result;
        return builder;
      },
      update: (patch: Row) => {
        const defined = Object.entries(patch).filter(([, value]) => value !== undefined);
        let result: Answer | null = null;
        run = () => {
          if (!result) {
            letOtherRequestIn();
            result = update(table, matching(), Object.fromEntries(defined));
          }
          return result;
        };
        return builder;
      },
      delete: () => {
        run = () => {
          letOtherRequestIn();
          const gone = matching();
          db.tables[table] = (db.tables[table] ?? []).filter((row) => !gone.includes(row));
          return { data: gone, error: null };
        };
        return builder;
      },
      single: one(true),
      maybeSingle: one(false),
      then: (onDone: (value: Answer) => unknown, onFail?: (reason: unknown) => unknown) =>
        Promise.resolve().then(answer).then(onDone, onFail),
    };
    return builder;
  }

  // users.auth_user_id cascades, like login_accounts.
  async function deleteUser(authUserId: string) {
    db.deletedLogins.push(authUserId);
    db.tables.users = (db.tables.users ?? []).filter((row) => row.auth_user_id !== authUserId);
    return { data: null, error: null };
  }

  const db: TwoLoginDb = {
    tables: { users: [], guides: [], pilgrims: [], booking_pilgrims: [] },
    deletedLogins: [],
    rpcCalls: [],
    appDisabled: false,
    peopleRefusal: null,
    failInsertInto: null,
    failSelectFrom: null,
    failNextSelectFrom: null,
    failUpdateOf: null,
    beforeNextWrite: null,
    addLogin,
    provision: async ({ email, organizationId, role }) => {
      const ownApp = organizationApps[organizationId] ?? RIHLAAH;
      const appId = APP_ROLES.includes(role) ? ownApp : RIHLAAH;
      const known = logins.get(`${appId}:${email.trim().toLowerCase()}`);
      const authUserId = known ?? addLogin(appId, email);
      return { authUserId, appId, created: !known, neverSignedIn: !known };
    },
    users: (organizationId) =>
      (db.tables.users ?? []).filter((row) => row.organization_id === organizationId),
    client: {
      from,
      rpc: async (name: string, args: Row) => {
        db.rpcCalls.push({ name, args });
        return { data: name.includes('token') ? [{ token: 'tok' }] : null, error: null };
      },
      auth: { admin: { deleteUser } },
    },
  };
  return db;
}
