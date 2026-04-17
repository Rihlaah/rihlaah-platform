// Shim for backward compatibility -- will be removed in Phase 2
export type { FlightData } from '@/lib/services/flight/flight-api';
export {
  getFlightByNumber,
  getFlightWithFallback,
  getLiveFlightData,
  searchFlightsByNumber,
} from '@/lib/services/flight/flight-api';
