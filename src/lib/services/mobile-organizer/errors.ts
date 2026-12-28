/** Why a call for a mobile organizer (card #817) is refused. */
export type MobileOrganizerRefusal =
  | 'alreadyOrganizer'
  | 'alreadyMobileOrganizer'
  | 'duplicate'
  | 'sharedAccess'
  | 'notFound'
  | 'appDisabled'
  | 'conflict';

export class MobileOrganizerError extends Error {
  readonly refusal: MobileOrganizerRefusal;

  constructor(refusal: MobileOrganizerRefusal) {
    super(`mobile organizer refused: ${refusal}`);
    this.name = 'MobileOrganizerError';
    this.refusal = refusal;
  }
}
