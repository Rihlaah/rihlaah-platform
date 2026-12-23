import { isBookableExtra } from '@/lib/booking-settings/booking-categories';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface ExtrasSelectionInput {
  extra_code?: string;
  name?: string;
  code?: string;
  quantity: number;
}

interface ExtraConfig {
  code: string;
  name: string;
  description: string;
  price_type: string;
  unit_price: number;
  max_quantity: number;
  is_default_selected: boolean;
  is_active: boolean;
}

export interface EnrichedExtra {
  extra_code: string | undefined;
  name: string;
  unit_price: number;
  price_type: string;
  quantity: number;
  total_price: number;
}

interface RawExtraConfig {
  trip_accommodation_id?: string | null;
  code?: string;
  name?: string;
  description?: string;
  price_type?: string;
  unit_price?: number;
  price_per_person?: number;
  max_quantity?: number;
  is_default_selected?: boolean;
  is_active?: boolean;
}

const ROUNDING_FACTOR = 100;

function resolveUnitPrice(raw: RawExtraConfig): number {
  if (raw.unit_price !== undefined) {
    return raw.unit_price;
  }
  return raw.price_per_person || 0;
}

function buildExtraConfig(raw: RawExtraConfig): ExtraConfig | null {
  const code = raw.code || raw.name;
  if (!code || raw.is_active === false) {
    return null;
  }

  return {
    code,
    name: raw.name || code,
    description: raw.description || '',
    price_type: raw.price_type || 'per_person',
    unit_price: resolveUnitPrice(raw),
    max_quantity: raw.max_quantity || 0,
    is_default_selected: raw.is_default_selected || false,
    is_active: true,
  };
}

async function fetchExtrasConfig(
  organizationId: string,
  tripId: string,
): Promise<Map<string, ExtraConfig>> {
  const [orgResult, tripResult] = await Promise.all([
    getSupabaseAdmin()
      .from('organization_booking_settings')
      .select('extras_config')
      .eq('organization_id', organizationId)
      .single(),
    getSupabaseAdmin()
      .from('trip_booking_settings')
      .select('extras_config_override')
      .eq('trip_id', tripId)
      .single(),
  ]);

  const rawConfig = tripResult.data?.extras_config_override || orgResult.data?.extras_config;
  const configArray: RawExtraConfig[] = Array.isArray(rawConfig) ? rawConfig : [];

  const map = new Map<string, ExtraConfig>();
  for (const raw of configArray.filter(isBookableExtra)) {
    const config = buildExtraConfig(raw);
    if (config) {
      map.set(config.code, config);
    }
  }
  return map;
}

function findExtraConfig(
  extra: ExtrasSelectionInput,
  configMap: Map<string, ExtraConfig>,
): ExtraConfig {
  const lookupKey = extra.extra_code || extra.name || extra.code || '';
  const config = configMap.get(lookupKey) || (extra.name ? configMap.get(extra.name) : undefined);

  if (!config) {
    throw new Error(
      `Extra config not found for code: ${lookupKey}. Available: ${Array.from(configMap.keys()).join(', ')}`,
    );
  }
  return config;
}

function calculateExtraTotal(unitPrice: number, quantity: number, priceType: string): number {
  const total = priceType === 'per_person' ? unitPrice * quantity : unitPrice;
  return Math.round(total * ROUNDING_FACTOR) / ROUNDING_FACTOR;
}

function enrichSingleExtra(extra: ExtrasSelectionInput, config: ExtraConfig): EnrichedExtra {
  if (config.unit_price === null || config.unit_price === undefined) {
    throw new Error(`Unit price is missing for extra: ${config.code}`);
  }

  return {
    extra_code: extra.extra_code,
    name: config.name,
    unit_price: config.unit_price,
    price_type: config.price_type,
    quantity: extra.quantity,
    total_price: calculateExtraTotal(config.unit_price, extra.quantity, config.price_type),
  };
}

export async function enrichExtrasPricing(params: {
  extrasSelection: ExtrasSelectionInput[] | null | undefined;
  organizationId: string;
  tripId: string;
}): Promise<EnrichedExtra[] | null> {
  if (!params.extrasSelection?.length) {
    return null;
  }

  const configMap = await fetchExtrasConfig(params.organizationId, params.tripId);

  return params.extrasSelection.map((extra) => {
    const config = findExtraConfig(extra, configMap);
    return enrichSingleExtra(extra, config);
  });
}
