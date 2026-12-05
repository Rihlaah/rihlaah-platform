import type { HajjPersonType, HajjRelationship } from '@/lib/validations/hajj-registration.schema';

// Card #683: Dutch labels of the person fields, shared by the wizard and the e-mails.

export const HAJJ_PERSON_TYPE_LABELS: Record<HajjPersonType, string> = {
  adult: 'Volwassene',
  child: 'Kind',
  baby: 'Baby',
};

export const HAJJ_RELATIONSHIP_LABELS: Record<HajjRelationship, string> = {
  self: 'Hoofdaanmelder',
  partner: 'Partner',
  child: 'Kind',
  parent: 'Ouder',
  sibling: 'Broer of zus',
  other: 'Anders',
};
