/** The step-1 ("Reisgegevens") fields of the new-trip wizard. */
export interface Step1Fields {
  trip_name: string;
  start_date: string;
  end_date: string;
  lead_guide_id: string;
  city_count: number;
}

/**
 * Card #604: the guide is optional, so step 1 is complete without one.
 * Name, dates and city count stay required.
 */
export function isStep1Complete(fields: Step1Fields): boolean {
  return Boolean(
    fields.trip_name.trim() && fields.start_date && fields.end_date && fields.city_count > 0,
  );
}

/** Card #604: "Selecteer begeleider" ('') means no guide, sent as null. */
export function toLeadGuideId(selectedGuideId: string): string | null {
  return selectedGuideId || null;
}
