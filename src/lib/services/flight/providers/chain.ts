import 'server-only';

import { FlightLookupError } from '../types';
import { flightaware } from './flightaware';
import { flightstats } from './flightstats';
import { flightview } from './flightview';

import type { FlightData, ProviderLookup, ProviderLookupInput } from '../types';

const HTTP_NOT_FOUND = 404;

interface NamedProvider {
  name: string;
  lookup: ProviderLookup;
}

const PROVIDERS: NamedProvider[] = [
  { name: 'flightview', lookup: flightview },
  { name: 'flightstats', lookup: flightstats },
  { name: 'flightaware', lookup: flightaware },
];

function logProviderFailure(_name: string, _error: unknown): void {}

function logProviderMiss(_name: string, _elapsedMs: number): void {}

function logProviderHit(_name: string, _elapsedMs: number): void {}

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
