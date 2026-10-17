// The key a selected extra is stored under in the booking flow's
// selectedExtras map. findExtraByKey (bookingPriceUtils.ts) reads the index
// back out of it, so every checkout template must build it exactly this way.

export interface ExtraKeySource {
  code?: string;
  id?: string;
  name?: string;
}

export function buildExtraSelectionKey(extra: ExtraKeySource, originalIndex: number): string {
  return `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
}
