// A tiny in-memory stand-in for the service-role Supabase client, for the
// site API tests (card #756). It understands the calls the site layer makes:
// select().eq()...maybeSingle(), select().eq().in()..., update().eq().or(),
// insert(). Filters other than eq/in/gt/order/limit/or are not needed.

type Row = Record<string, unknown>;

export interface FakeDb {
  tables: Record<string, Row[]>;
  updates: { table: string; values: Row; filters: [string, unknown][] }[];
  inserts: { table: string; rows: Row[] }[];
  selects: { table: string; columns: string }[];
  failing: Set<string>;
  /** The error an RPC answers with. */
  rpcErrors: Record<string, { code: string; message: string }>;
  /** What an RPC answers; without a result it answers `false`. */
  rpcResults: Record<string, unknown>;
}

export function createFakeDb(tables: Record<string, Row[]> = {}): FakeDb {
  return {
    tables,
    updates: [],
    inserts: [],
    selects: [],
    failing: new Set(),
    rpcErrors: {},
    rpcResults: {},
  };
}

function matches(row: Row, filters: [string, unknown][]): boolean {
  return filters.every(([column, value]) =>
    Array.isArray(value) ? value.includes(row[column]) : row[column] === value,
  );
}

function selectBuilder(db: FakeDb, table: string) {
  const filters: [string, unknown][] = [];
  const minimums: [string, string | number][] = [];
  const isAboveMinimums = (row: Row) =>
    minimums.every(
      ([column, minimum]) => ((row[column] as string | number | null) ?? '') > minimum,
    );
  const result = () => {
    if (db.failing.has(table)) {
      return { data: null, error: { message: `${table} read failed`, code: 'XX000' } };
    }
    const rows = (db.tables[table] ?? []).filter((row) => matches(row, filters));
    return { data: rows.filter(isAboveMinimums), error: null };
  };
  const builder = {
    select: (columns: string = '*') => {
      db.selects.push({ table, columns });
      return builder;
    },
    eq: (column: string, value: unknown) => {
      filters.push([column, value]);
      return builder;
    },
    in: (column: string, values: unknown[]) => {
      filters.push([column, values]);
      return builder;
    },
    gt: (column: string, minimum: string | number) => {
      minimums.push([column, minimum]);
      return builder;
    },
    order: () => builder,
    limit: () => builder,
    maybeSingle: async () => {
      const { data, error } = result();
      return { data: data ? (data[0] ?? null) : null, error };
    },
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve),
  };
  return builder;
}

function updateBuilder(db: FakeDb, table: string, values: Row) {
  const filters: [string, unknown][] = [];
  const builder = {
    eq: (column: string, value: unknown) => {
      filters.push([column, value]);
      return builder;
    },
    or: async () => {
      db.updates.push({ table, values, filters });
      return { error: null };
    },
  };
  return builder;
}

export function fakeSupabaseClient(db: FakeDb) {
  return {
    rpc: async (name: string) => {
      const error = db.rpcErrors[name] ?? null;
      const answer = name in db.rpcResults ? db.rpcResults[name] : false;
      return { data: error ? null : answer, error };
    },
    from: (table: string) => ({
      ...selectBuilder(db, table),
      update: (values: Row) => updateBuilder(db, table, values),
      insert: async (rows: Row | Row[]) => {
        db.inserts.push({ table, rows: Array.isArray(rows) ? rows : [rows] });
        return { error: db.failing.has(`${table}:insert`) ? { message: 'insert failed' } : null };
      },
    }),
  };
}
