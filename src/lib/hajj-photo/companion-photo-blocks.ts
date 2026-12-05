// Card #683 (round 3): how many co-traveller photo blocks guide step 2 shows. Pure, so it is tested.

export interface CompanionBlockInput {
  // Co-travellers announced in the registration from this device (0 when not registered here).
  announced: number;
  // Blocks the visitor added by hand during this visit.
  addedByHand: number;
  // The highest co-traveller number with a file on this device (0 for none), so a block with files
  // comes back after a reload.
  highestWithFiles: number;
  // The season's max_persons - 1.
  maximum: number;
}

export function companionBlockCount(input: CompanionBlockInput): number {
  const wanted = Math.max(input.announced, input.addedByHand, input.highestWithFiles, 0);
  return Math.min(wanted, Math.max(input.maximum, 0));
}

/** Only the last block, and only when the visitor added it, can be removed (no renumbering). */
export function isRemovableCompanionBlock(
  companionNumber: number,
  input: { count: number; announced: number },
): boolean {
  return companionNumber === input.count && companionNumber > input.announced;
}

export function highestPersonIndexOf(personIndexes: number[]): number {
  return personIndexes.reduce((highest, index) => Math.max(highest, index), 0);
}
