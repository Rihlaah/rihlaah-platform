import 'server-only';

import { processCompletion } from '@/lib/services/booking/booking-completion-service';
import { saveDraft, uploadDraft } from '@/lib/services/booking/booking-draft-service';
import { saveBookingExtrasAssignments } from '@/lib/services/booking/booking-extras-service';
import { uploadPassportPhotoDraft } from '@/lib/services/booking/booking-photo-draft-service';

import { isRoomChooser, sharesMainBookerContact } from './site-completion-rules';

import type { CompletionForm } from './site-completion-form';
import type {
  SiteCompletionDraft,
  SiteCompletionSubmission,
  SiteCompletionUpload,
  SiteDraftPerson,
  SiteSubmittedPerson,
} from '@/lib/validations/sites-v1-complete-profile.schema';

// Saves through the services of our own page, in the shape those services take.

function listOrNull(values: string[] | null): string[] | null {
  return values && values.length > 0 ? values : null;
}

function draftPersonPayload({ id, wheelchair, ...person }: SiteDraftPerson) {
  return {
    ...person,
    booking_pilgrim_id: id,
    medical_conditions: listOrNull(person.medical_conditions),
    wheelchair_usage: wheelchair,
  };
}

export async function saveSiteCompletionDraft(draft: SiteCompletionDraft): Promise<void> {
  await saveDraft({ token: draft.token, pilgrims: draft.persons.map(draftPersonPayload) });
}

export async function storeSiteCompletionUpload(upload: SiteCompletionUpload): Promise<void> {
  const params = { token: upload.token, bookingPilgrimId: upload.person_id, file: upload.file };
  await (upload.kind === 'photo' ? uploadPassportPhotoDraft(params) : uploadDraft(params));
}

function submittedPersonPayload(form: CompletionForm, sent: SiteSubmittedPerson) {
  const { id, wheelchair, room, use_main_booker_contact: _asked, ...person } = sent;
  const sharesContact = sharesMainBookerContact(form, sent);
  return {
    ...person,
    booking_pilgrim_id: id,
    // Without an address the person is linked to the main booker's login. The main booker's own
    // address here would overwrite the main booker.
    email: (sharesContact ? null : person.email) ?? undefined,
    use_main_booker_data: sharesContact,
    medical_conditions: listOrNull(person.medical_conditions),
    wheelchair_usage: wheelchair,
    preferred_roomtype: (isRoomChooser(form, id) ? room : null) ?? undefined,
    auth_user_id: null,
    preferred_contact_method: null,
  };
}

export async function submitSiteCompletion(
  form: CompletionForm,
  submission: SiteCompletionSubmission,
): Promise<void> {
  const { token, extras, version } = submission;
  if (extras.length > 0) {
    await saveBookingExtrasAssignments({
      token,
      extras: extras.map(({ code, assignments }) => ({
        extra_code: code,
        assignments: assignments.map(({ person_id: personId, quantity }) => ({
          booking_pilgrim_id: personId,
          quantity,
        })),
      })),
    });
  }
  await processCompletion({
    token,
    pilgrims: submission.persons.map((person) => submittedPersonPayload(form, person)),
    expectedVersion: version ?? undefined,
  });
}
