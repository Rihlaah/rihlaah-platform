import { getSupabaseAdmin } from '@/lib/supabase/admin';

export interface MedicalCondition {
  condition: string;
  count: number;
  percentage: number;
}

export interface MobilityNeeds {
  rolstoel: number;
}

export interface MedicalNeedsResult {
  medicalConditions: MedicalCondition[];
  mobilityNeeds: MobilityNeeds;
  totalPilgrims: number;
}

interface PilgrimMedicalData {
  id: string;
  medische_aandoeningen: string | null;
  rolstoel: boolean | null;
}

interface TripPilgrimRow {
  pilgrim: PilgrimMedicalData | null;
}

function splitMedicalConditions(rawConditions: string): string[] {
  return rawConditions
    .split(/[,;.\n\r]+/)
    .map((condition) => condition.trim())
    .filter((condition) => condition.length > 0);
}

function normalizeConditionName(condition: string): string {
  return condition.charAt(0).toUpperCase() + condition.slice(1).toLowerCase();
}

function aggregateConditionsFromPilgrim(
  conditions: string,
  conditionsMap: Map<string, number>,
): void {
  const splitConditions = splitMedicalConditions(conditions);
  for (const condition of splitConditions) {
    const normalized = normalizeConditionName(condition);
    conditionsMap.set(normalized, (conditionsMap.get(normalized) ?? 0) + 1);
  }
}

function buildMedicalConditionsArray(
  conditionsMap: Map<string, number>,
  totalPilgrims: number,
): MedicalCondition[] {
  return Array.from(conditionsMap.entries())
    .map(([condition, count]) => ({
      condition,
      count,
      percentage: totalPilgrims > 0 ? Math.round((count / totalPilgrims) * 100) : 0,
    }))
    .sort((first, second) => second.count - first.count);
}

function processPilgrimsData(pilgrims: TripPilgrimRow[]): {
  conditionsMap: Map<string, number>;
  totalPilgrims: number;
  rolstoelCount: number;
} {
  const conditionsMap = new Map<string, number>();
  let totalPilgrims = 0;
  let rolstoelCount = 0;

  for (const tripPilgrim of pilgrims) {
    const pilgrim = tripPilgrim.pilgrim;
    if (!pilgrim) {
      continue;
    }

    totalPilgrims++;

    if (pilgrim.rolstoel) {
      rolstoelCount++;
    }

    if (pilgrim.medische_aandoeningen?.trim()) {
      aggregateConditionsFromPilgrim(pilgrim.medische_aandoeningen, conditionsMap);
    }
  }

  return { conditionsMap, totalPilgrims, rolstoelCount };
}

async function fetchTripPilgrimsWithMedicalData(tripId: string): Promise<TripPilgrimRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('trip_pilgrims')
    .select(
      `
      pilgrim:pilgrims(
        id,
        medische_aandoeningen,
        rolstoel
      )
    `,
    )
    .eq('trip_id', tripId);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []) as unknown as TripPilgrimRow[];
}

export async function getMedicalNeedsForTrip(tripId: string): Promise<MedicalNeedsResult | null> {
  const pilgrims = await fetchTripPilgrimsWithMedicalData(tripId);

  if (pilgrims.length === 0) {
    return null;
  }

  const { conditionsMap, totalPilgrims, rolstoelCount } = processPilgrimsData(pilgrims);
  const medicalConditions = buildMedicalConditionsArray(conditionsMap, totalPilgrims);

  return {
    medicalConditions,
    mobilityNeeds: { rolstoel: rolstoelCount },
    totalPilgrims,
  };
}
