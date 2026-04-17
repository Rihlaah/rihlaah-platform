import { getSupabaseAdmin } from '@/lib/supabase/admin';

type SupabaseAdmin = ReturnType<typeof getSupabaseAdmin>;

interface FinanceParams {
  month: number;
  year: number;
}

interface OrganizationFinance {
  organization_id: string;
  bedrijfsnaam: string;
  logo_url: string | null;
  aantal_boekingen: number;
  aantal_pelgrims: number;
  vaste_kosten: number;
  variabele_kosten: number;
  totaal_bedrag: number;
  invoice_status: string;
}

interface DateRange {
  startDate: string;
  endDate: string;
}

interface OrgFinanceContext {
  supabase: SupabaseAdmin;
  org: Record<string, unknown>;
  range: DateRange;
  params: FinanceParams;
}

const END_HOUR = 23;
const END_MINUTE = 59;
const END_SECOND = 59;
const END_MILLISECOND = 999;

export async function fetchAdminFinanceData(
  params: FinanceParams,
): Promise<{ data?: OrganizationFinance[]; error?: string }> {
  const supabase = getSupabaseAdmin();
  const range = buildDateRange(params);

  const { data: organizations, error } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, organization_booking_settings!left(branding_logo_url)')
    .order('bedrijfsnaam', { ascending: true });

  if (error) {
    return { error: error.message };
  }

  if (!organizations || organizations.length === 0) {
    return { data: [] };
  }

  const financeData = await Promise.all(
    organizations.map((org) => calculateOrganizationFinance({ supabase, org, range, params })),
  );

  return { data: financeData };
}

function buildDateRange(params: FinanceParams): DateRange {
  const start = new Date(params.year, params.month - 1, 1);
  const end = new Date(
    params.year,
    params.month,
    0,
    END_HOUR,
    END_MINUTE,
    END_SECOND,
    END_MILLISECOND,
  );
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

async function calculateOrganizationFinance(
  context: OrgFinanceContext,
): Promise<OrganizationFinance> {
  const orgId = context.org.id as string;

  const [fixedCosts, bookingStats, invoiceStatus] = await Promise.all([
    fetchFixedCosts(context.supabase, orgId, context.range),
    fetchBookingStats(context.supabase, orgId, context.range),
    fetchInvoiceStatus(context.supabase, orgId, context.params),
  ]);

  return {
    organization_id: orgId,
    bedrijfsnaam: context.org.bedrijfsnaam as string,
    logo_url: extractLogoUrl(context.org.organization_booking_settings),
    aantal_boekingen: bookingStats.count,
    aantal_pelgrims: bookingStats.pilgrims,
    vaste_kosten: fixedCosts,
    variabele_kosten: bookingStats.variableRevenue,
    totaal_bedrag: fixedCosts + bookingStats.variableRevenue,
    invoice_status: invoiceStatus,
  };
}

async function fetchFixedCosts(
  supabase: SupabaseAdmin,
  orgId: string,
  range: DateRange,
): Promise<number> {
  const { data } = await supabase
    .from('organization_subscriptions')
    .select('id, plan_id, subscription_plans!inner(id, prijs, price_per_pax)')
    .eq('organisatie_id', orgId)
    .eq('status', 'actief')
    .lte('start_datum', range.endDate)
    .gte('eind_datum', range.startDate)
    .order('start_datum', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!data?.subscription_plans) {
    return 0;
  }

  const plan = data.subscription_plans as unknown as { prijs?: number } | { prijs?: number }[];
  return Array.isArray(plan) ? plan[0]?.prijs || 0 : plan?.prijs || 0;
}

async function fetchBookingStats(
  supabase: SupabaseAdmin,
  orgId: string,
  range: DateRange,
): Promise<{ count: number; pilgrims: number; variableRevenue: number }> {
  const { data } = await supabase
    .from('bookings')
    .select('id, total_fee, pilgrims_count')
    .eq('organisation_id', orgId)
    .eq('booking_status', 'confirmed')
    .gte('created_at', range.startDate)
    .lte('created_at', range.endDate);

  const bookings = data || [];

  return {
    count: bookings.length,
    pilgrims: bookings.reduce((sum, booking) => sum + (booking.pilgrims_count || 0), 0),
    variableRevenue: bookings.reduce((sum, booking) => sum + (Number(booking.total_fee) || 0), 0),
  };
}

async function fetchInvoiceStatus(
  supabase: SupabaseAdmin,
  orgId: string,
  params: FinanceParams,
): Promise<string> {
  const { data } = await supabase
    .from('organization_invoice_payments')
    .select('status')
    .eq('organisation_id', orgId)
    .eq('month', params.month)
    .eq('year', params.year)
    .maybeSingle();

  return data?.status || 'open';
}

function extractLogoUrl(bookingSettings: unknown): string | null {
  const settings = bookingSettings as
    | { branding_logo_url?: string | null }
    | { branding_logo_url?: string | null }[]
    | null;

  if (Array.isArray(settings)) {
    return settings[0]?.branding_logo_url || null;
  }

  return settings?.branding_logo_url || null;
}
