import 'server-only';

import {
  findOpenPackageRegistration,
  findPackageRegistration,
  type HajjPackageScope,
} from './package-access';
import { accepted, NOT_FOUND_REFUSAL, refused } from './package-outcome';
import { toSubmitPayload } from './package-payload';
import {
  readPackageContext,
  reportNoPackage,
  reportPackage,
  submitDetails,
  submitPackage,
} from './package-repository';
import { toPackageView } from './package-view';

import type { HajjPackageOutcome, HajjPackageRefused } from './package-outcome';
import type { HajjPackageRpcOpen, HajjPackageRpcState, HajjPackageView } from './package-types';
import type {
  HajjPackageReport,
  HajjPackageSave,
} from '@/lib/validations/hajj-package-save.schema';

// Card #768: the personal Hajj package page. One service for the platform's page and for client
// sites; the routes add their own rate limits and error shapes. The token is the only proof: it
// works whatever the organization's public pages or the season's status.

async function viewOf(state: HajjPackageRpcState): Promise<HajjPackageOutcome<HajjPackageView>> {
  const context = await readPackageContext(state.organization_id, state.season_id);
  return context ? accepted(toPackageView(state, context)) : refused(NOT_FOUND_REFUSAL);
}

export async function openHajjPackage(
  token: string,
  scope: HajjPackageScope = {},
): Promise<HajjPackageOutcome<HajjPackageView>> {
  const found = await findPackageRegistration(token, scope);
  return found.ok ? viewOf(found.value) : found;
}

/** Card #830: step 1, answered with yes: which package and for how many persons. */
export async function reportHajjPackage(
  report: HajjPackageReport,
  scope: HajjPackageScope = {},
): Promise<HajjPackageOutcome<HajjPackageView>> {
  const current = await findOpenPackageRegistration(report.token, scope);
  if (!current.ok) {
    return current;
  }
  const reported = await reportPackage(report.token, report.package_id, report.person_count);
  return reported.ok ? viewOf(reported.value) : reported;
}

type NamedPerson = { first_name?: string | null; last_name?: string | null };

const fullName = (person: NamedPerson | undefined) =>
  [person?.first_name, person?.last_name].filter(Boolean).join(' ');

/** Card #764: a passport number that is used already is reported with the name of its traveller. */
function withTravellerNames(
  saved: HajjPackageRefused,
  state: HajjPackageRpcOpen,
  { companions }: HajjPackageSave,
): HajjPackageRefused {
  const { refusal } = saved;
  if (!refusal.passport) {
    return saved;
  }
  const main = state.persons.find((person) => person.is_main_applicant);
  const names = [main, ...companions].map(fullName);
  return refused({ ...refusal, passport: { ...refusal.passport, names } });
}

export async function saveHajjPackage(
  save: HajjPackageSave,
  scope: HajjPackageScope = {},
): Promise<HajjPackageOutcome<HajjPackageView>> {
  const current = await findOpenPackageRegistration(save.token, scope);
  if (!current.ok) {
    return current;
  }
  const payload = toSubmitPayload(save, current.value.registration.draft_id);
  if (!payload.ok) {
    return payload;
  }
  const submit = 'package_id' in save && save.package_id ? submitPackage : submitDetails;
  const saved = await submit(save.token, payload.value);
  return saved.ok ? viewOf(saved.value) : withTravellerNames(saved, current.value, save);
}

export async function reportHajjNoPackage(
  token: string,
  scope: HajjPackageScope = {},
): Promise<HajjPackageOutcome<HajjPackageView>> {
  const current = await findOpenPackageRegistration(token, scope);
  if (!current.ok) {
    return current;
  }
  const reported = await reportNoPackage(token);
  return reported.ok ? viewOf(reported.value) : reported;
}
