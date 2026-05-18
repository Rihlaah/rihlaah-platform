import 'server-only';

import { FlightLookupError } from '../types';
import { aviationstack } from './aviationstack';
import { pocketworld } from './pocketworld';
import { skylink } from './skylink';

import type { FlightData, ProviderLookup, ProviderLookupInput } from '../types';

const HTTP_NOT_FOUND = 404;

interface NamedProvider {
  name: string;
  lookup: ProviderLookup;
}

const PROVIDERS: NamedProvider[] = [
  { name: 'aviationstack', lookup: aviationstack },
  { name: 'skylink', lookup: skylink },
  { name: 'pocketworld', lookup: pocketworld },
];

function logProviderFailure(name: string, error: unknown): void {
  const message = error instanceof Error ? error.message : 'unknown error';
  console.error(`[flight-lookup] provider ${name} failed: ${message}`);
}

function logProviderMiss(name: string, elapsedMs: number): void {
  console.warn(`[flight-lookup] provider ${name} returned no data in ${elapsedMs}ms`);
}

function logProviderHit(name: string, elapsedMs: number): void {
  console.warn(`[flight-lookup] provider ${name} matched in ${elapsedMs}ms`);
}

async function tryProvider(
  provider: NamedProvider,
  input: ProviderLookupInput,
): Promise<FlightData | null> {
  const start = Date.now();
  try {
    const result = await provider.lookup(input);
    const elapsed = Date.now() - start;
    if (result) {
      logProviderHit(provider.name, elapsed);
      return result;
    }
    logProviderMiss(provider.name, elapsed);
    return null;
  } catch (error) {
    logProviderFailure(provider.name, error);
    return null;
  }
}

export async function lookupAcrossProviders(input: ProviderLookupInput): Promise<FlightData> {
  for (const provider of PROVIDERS) {
    const result = await tryProvider(provider, input);
    if (result) {
      return result;
    }
  }
  throw new FlightLookupError('Geen vlucht gevonden voor de opgegeven gegevens', HTTP_NOT_FOUND);
}
