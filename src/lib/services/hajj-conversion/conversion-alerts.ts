import 'server-only';

import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type {
  HajjAccountOutcome,
  HajjConvertedPerson,
  HajjDocumentCopyKind,
} from './conversion-types';
import type { HajjDocumentCopy } from './copy-documents';
import type { OrgAlertInput } from '@/lib/services/alerts/raise-org-alert';

// Card #772: what a conversion could not finish stays on the organiser's alert list, one alert per
// pilgrim, because the result on screen is gone once it is closed. The alerts are Dutch, like the
// other organisation alerts.

const DOCUMENT_WORDS: Record<HajjDocumentCopyKind, string> = {
  passport: 'de paspoortkopie',
  pasfoto: 'de pasfoto',
  nusuk_confirmation: 'de Nusuk-bevestiging',
};

export interface HajjConversionProblems {
  organizationId: string;
  registrationNumber: string;
  tripId: string;
  documents: HajjDocumentCopy[];
  persons: (HajjConvertedPerson & { pilgrimId: string })[];
}

type PilgrimAlert = Pick<OrgAlertInput, 'category' | 'title' | 'message' | 'pilgrimId'>;

function documentAlerts({ documents, registrationNumber }: HajjConversionProblems): PilgrimAlert[] {
  const failed = documents.filter((document) => document.outcome === 'failed');
  const pilgrimIds = [...new Set(failed.map((document) => document.pilgrimId))];
  return pilgrimIds.map((pilgrimId) => {
    const own = failed.filter((document) => document.pilgrimId === pilgrimId);
    const words = own.map((document) => DOCUMENT_WORDS[document.kind]).join(' en ');
    return {
      pilgrimId,
      category: 'documentation',
      title: 'Hadj: document niet overgenomen',
      message: `Bij het omzetten van aanmelding ${registrationNumber} is ${words} van ${own[0].name} niet bij de pelgrim gezet. Voeg het daar toe.`,
    };
  });
}

/** The outcomes that leave a traveller without the account they should have. */
const WITHOUT_ACCOUNT: ReadonlySet<HajjAccountOutcome> = new Set([
  'failed',
  'no_email',
  'no_account_pages',
  'app_disabled',
]);

type ConvertedPilgrim = HajjConversionProblems['persons'][number];

function accountProblem({ account, name }: ConvertedPilgrim, registrationNumber: string) {
  const start = `Bij het omzetten van aanmelding ${registrationNumber}`;
  if (account === 'app_disabled') {
    return {
      title: 'Hadj: account niet aangemaakt',
      message: `${start} is geen account gemaakt voor ${name}. De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.`,
    };
  }
  return account === 'no_account_pages'
    ? {
        title: 'Geen activatiemail verstuurd',
        message: `${start} is er geen activatiemail verstuurd aan ${name}: geen accountpagina's ingesteld voor deze app.`,
      }
    : {
        title: 'Hadj: account niet aangemaakt',
        message: `${start} is het account of de uitnodiging van ${name} niet gelukt. Controleer de pelgrim.`,
      };
}

function accountAlerts({ persons, registrationNumber }: HajjConversionProblems): PilgrimAlert[] {
  return persons
    .filter((person) => WITHOUT_ACCOUNT.has(person.account))
    .map((person) => ({
      pilgrimId: person.pilgrimId,
      category: 'operational',
      ...accountProblem(person, registrationNumber),
    }));
}

/** Never throws: an alert that cannot be raised must not hide the conversion. */
export async function alertHajjConversionProblems(problems: HajjConversionProblems): Promise<void> {
  for (const alert of [...documentAlerts(problems), ...accountAlerts(problems)]) {
    try {
      await raiseOrgAlert(getSupabaseAdmin(), {
        ...alert,
        organizationId: problems.organizationId,
        tripId: problems.tripId,
        urgency: 'medium',
        actionLink: `/dashboard/organisator/pelgrims/${alert.pilgrimId}`,
      });
    } catch (error: unknown) {
      console.error('[hajj-conversion] raising an alert failed', error);
    }
  }
}
