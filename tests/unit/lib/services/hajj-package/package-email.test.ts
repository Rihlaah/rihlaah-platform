import { describe, expect, it } from 'vitest';

import { travellerEmailProblems } from '@/lib/services/hajj-package/page/package-email';
import {
  newTraveller,
  type PackageForm,
  packageFormOf,
  type PackageTravellerFields,
} from '@/lib/services/hajj-package/page/package-form';

import { openRegistration } from '../../../../stubs/hajj-package';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

// Card #772: the page asks every traveller for an address of their own, or the choice to be linked
// to the main applicant. The routes do not: this is a rule of the form.

const MAIN_ADDRESSES = ['Yusuf@Example.test', null, undefined];

function formWith(...travellers: Partial<PackageTravellerFields>[]): PackageForm {
  const state = openRegistration();
  const view = { ...state, season: {}, organization: {} } as unknown as HajjPackageOpenView;
  return {
    ...packageFormOf(view),
    companions: travellers.map((fields, index) => ({
      ...newTraveller(`n${index}`),
      ...fields,
    })),
  };
}

const problemsOf = (...travellers: Partial<PackageTravellerFields>[]) =>
  travellerEmailProblems(formWith(...travellers), MAIN_ADDRESSES);

describe('the e-mail address of a traveller', () => {
  it('is required for an adult', () => {
    expect(problemsOf({ email: '  ' })).toEqual({ 'companions.0.email': 'emailRequired' });
  });

  it.each([
    ['an adult who is linked', { no_email: true }],
    ['a child', { person_type: 'child' }],
    ['an adult with an address of their own', { email: 'amina@example.test' }],
  ])('may be empty or own for %s', (_label, fields) => {
    expect(problemsOf(fields)).toEqual({});
  });

  it.each([
    ['an adult', 'adult'],
    ['a child', 'child'],
  ])('is not the main applicant’s for %s, whatever the case', (_label, personType) => {
    expect(problemsOf({ person_type: personType, email: ' YUSUF@example.test ' })).toEqual({
      'companions.0.email': 'emailTaken',
    });
  });

  it('is not that of another traveller, and the later one is named', () => {
    expect(
      problemsOf(
        { email: 'amina@example.test' },
        { person_type: 'child', email: 'Amina@example.test ' },
      ),
    ).toEqual({ 'companions.1.email': 'emailTaken' });
  });
});
