// In-memory stand-in for the service-role client used by the card #587
// account-creation routes. Tables are plain row arrays; the query builder
// understands the eq/select/insert/update/delete chains those routes use.
// Unique (organization_id, email) is enforced on users and pilgrims like the
// real indexes, so a duplicate insert returns a 23505 error.

export type Row = Record<string, unknown>;

export interface FakeDb {
  tables: Record<string, Row[]>;
  deletedLogins: string[];
  rateLimitHits: Map<string, number>;
  client: unknown;
}

const UNIQUE_PER_ORGANIZATION = new Set(['users', 'pilgrims']);

function matches(row: Row, filters: Row): boolean {
  return Object.entries(filters).every(([column, value]) => row[column] === value);
}

function violatesUnique(table: string, rows: Row[], candidate: Row): boolean {
  if (!UNIQUE_PER_ORGANIZATION.has(table)) {
    return false;
  }
  return rows.some(
    (row) =>
      row.organization_id === candidate.organization_id &&
      String(row.email).toLowerCase() === String(candidate.email).toLowerCase(),
  );
}

function insertInto(db: FakeDb, table: string, row: Row) {
  const rows = (db.tables[table] ??= []);
  if (violatesUnique(table, rows, row)) {
    return { data: null, error: { code: '23505', message: 'duplicate key value' } };
  }
  const stored = { id: `${table}-${rows.length + 1}`, ...row };
  rows.push(stored);
  return { data: stored, error: null };
}

function builder(db: FakeDb, table: string) {
  const filters: Row = {};
  const patterns: [string, string][] = [];
  let pendingUpdate: Row | null = null;
  let pendingDelete = false;
  let inserted: { data: Row | null; error: unknown } | null = null;
  const rows = () =>
    (db.tables[table] ??= []).filter(
      (row) =>
        matches(row, filters) &&
        patterns.every(([column, value]) => String(row[column]).toLowerCase() === value),
    );
  const settle = () => {
    if (pendingUpdate) {
      rows().forEach((row) => Object.assign(row, pendingUpdate));
    }
    if (pendingDelete) {
      db.tables[table] = (db.tables[table] ?? []).filter((row) => !matches(row, filters));
    }
    return { data: inserted?.data ?? rows(), error: inserted?.error ?? null };
  };
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => ((filters[column] = value), chain),
    contains: () => chain,
    // Only exact patterns (wildcards escaped), so a case-insensitive compare.
    ilike: (column: string, pattern: string) => (
      patterns.push([column, pattern.replace(/\\(.)/g, '$1').toLowerCase()]),
      chain
    ),
    limit: () => chain,
    insert: (row: Row) => ((inserted = insertInto(db, table, row)), chain),
    update: (patch: Row) => ((pendingUpdate = patch), chain),
    delete: () => ((pendingDelete = true), chain),
    maybeSingle: async () => {
      const result = settle();
      return { data: inserted ? result.data : (rows()[0] ?? null), error: result.error };
    },
    single: async () => chain.maybeSingle(),
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(settle()).then(resolve, reject),
  };
  return chain;
}

function rateLimitRpc(db: FakeDb, args: Row) {
  const key = String(args.p_key);
  const hits = (db.rateLimitHits.get(key) ?? 0) + 1;
  db.rateLimitHits.set(key, hits);
  const allowed = hits <= Number(args.p_limit);
  return { data: [{ allowed, retry_after_seconds: allowed ? null : 900 }], error: null };
}

export function createFakeDb(): FakeDb {
  const db: FakeDb = { tables: {}, deletedLogins: [], rateLimitHits: new Map(), client: null };
  db.client = {
    from: (table: string) => builder(db, table),
    rpc: async (_name: string, args: Row) => rateLimitRpc(db, args),
    auth: {
      admin: {
        deleteUser: async (authUserId: string) => {
          db.deletedLogins.push(authUserId);
          return { data: {}, error: null };
        },
      },
    },
  };
  return db;
}
