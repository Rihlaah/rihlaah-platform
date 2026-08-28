import { describe, expect, it, vi } from 'vitest';

// ── Chainable + thenable Supabase query fake ─────────────────────────────────
// fetchAdminFinanceData() chains select/eq/lte/gte/order/limit before either
// awaiting the builder directly (bookings, organizations) or calling
// .maybeSingle() (organization_subscriptions, organization_invoice_payments).
// This fake supports both terminal shapes and records every call so table-
// specific resolvers can branch on which row (e.g. which organization_id)
// is being queried.

interface QueryCall {
  method: string;
  args: unknown[];
}

interface QueryResult {
  data: unknown;
  error: unknown;
}

function createQueryBuilder(resolve: (calls: QueryCall[]) => QueryResult) {
  const calls: QueryCall[] = [];
  const chainMethods = ['select', 'eq', 'lte', 'gte', 'order', 'limit'] as const;
  const builder: Record<string, unknown> = {};

  for (const method of chainMethods) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }

  builder.maybeSingle = async () => resolve(calls);
  builder.then = (
    onFulfilled: (value: QueryResult) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(resolve(calls)).then(onFulfilled, onRejected);

  return builder;
}

function findEqValue(calls: QueryCall[], column: string): unknown {
  return calls.find((call) => call.method === 'eq' && call.args[0] === column)?.args[1];
}

const ORG_A = { id: 'org-a', company_name: 'Test Org A' };
const ORG_B = { id: 'org-b', company_name: 'Test Org B' };

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table === 'organizations') {
        return createQueryBuilder(() => ({
          data: [
            { ...ORG_A, organization_booking_settings: null },
            { ...ORG_B, organization_booking_settings: null },
          ],
          error: null,
        }));
      }
      if (table === 'organization_subscriptions') {
        return createQueryBuilder(() => ({ data: null, error: null }));
      }
      if (table === 'bookings') {
        return createQueryBuilder(() => ({ data: [], error: null }));
      }
      if (table === 'organization_invoice_payments') {
        return createQueryBuilder((calls) => {
          const organizationId = findEqValue(calls, 'organization_id');
          if (organizationId === ORG_A.id) {
            return { data: { status: 'paid' }, error: null };
          }
          return { data: null, error: null };
        });
      }
      throw new Error(`Unexpected table in mock: ${table}`);
    },
  }),
}));

describe('TC-ANALYTICS-04: fetchAdminFinanceData invoice status per organisation', () => {
  it('resolves "paid" for an organisation with a matching invoice record', async () => {
    const { fetchAdminFinanceData } = await import('@/lib/services/admin/admin-finance-service');

    const result = await fetchAdminFinanceData({ month: 6, year: 2026 });

    const orgA = result.data?.find((org) => org.company_name === ORG_A.company_name);
    expect(orgA?.invoice_status).toBe('paid');
  });

  it('falls back to "open" for an organisation without an invoice record (maybeSingle -> null)', async () => {
    const { fetchAdminFinanceData } = await import('@/lib/services/admin/admin-finance-service');

    const result = await fetchAdminFinanceData({ month: 6, year: 2026 });

    const orgB = result.data?.find((org) => org.company_name === ORG_B.company_name);
    expect(orgB?.invoice_status).toBe('open');
  });
});
