import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';
import MobilePersonsStep from '@/components/booking/MobilePersonsStep';

import { intlWrapper } from '../../stubs/intl-wrapper';

import PersonsSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/PersonsSection';

// Card #703: the shipped default person types are generated Dutch text. The
// persons step shows them in the reader's language, and shows what an
// organisation typed exactly as typed. What is sent on (the name that keys the
// travelers) stays the stored text.

const TYPED_BY_ORGANISATION: PersonTypeConfig = {
  name: 'Jongeren',
  description: '12 t/m 17 jaar',
  label_singular: 'Jongere',
  category: 'adult',
  active: true,
  sortOrder: 4,
  price_rule: { kind: 'none' },
  room_places: 1,
};

const personTypes = [...DEFAULT_PERSON_TYPES, TYPED_BY_ORGANISATION];

type Wrapper = Awaited<ReturnType<typeof intlWrapper>>;

function renderDesktop(wrapper: Wrapper, updateTraveler = vi.fn()) {
  return render(
    <PersonsSection personTypes={personTypes} travelers={{}} updateTraveler={updateTraveler} />,
    { wrapper },
  );
}

function renderMobile(wrapper: Wrapper) {
  return render(
    <MobilePersonsStep
      personsList={personTypes}
      travelers={{}}
      updateTraveler={vi.fn()}
      isSoldOut={false}
      backgroundColor="#f3f4f6"
    />,
    { wrapper },
  );
}

const ENGLISH = ['Adults', 'From 12 years', 'Children', '2 to 11 years', 'Babies', '0 to 1 year'];
const ARABIC = [
  'البالغون',
  'من 12 سنة فما فوق',
  'الأطفال',
  'من 2 إلى 11 سنة',
  'الرضع',
  'من 0 إلى 1 سنة',
];
const DUTCH = [
  'Volwassenen',
  'Vanaf 12 jaar',
  'Kinderen',
  '2 t/m 11 jaar',
  "Baby's",
  '0 t/m 1 jaar',
];

function expectTexts(texts: string[]) {
  for (const text of texts) {
    expect(screen.getByText(text)).toBeInTheDocument();
  }
}

describe.each([
  ['desktop persons section', renderDesktop],
  ['mobile persons step', renderMobile],
])('the %s', (_label, renderStep) => {
  it('shows the defaults in English and the typed type as typed', async () => {
    renderStep(await intlWrapper('en'));

    expectTexts([...ENGLISH, 'Jongeren', '12 t/m 17 jaar']);
    expect(screen.queryByText('Volwassenen')).not.toBeInTheDocument();
  });

  it('shows the defaults in Arabic and the typed type as typed', async () => {
    renderStep(await intlWrapper('ar'));

    expectTexts([...ARABIC, 'Jongeren', '12 t/m 17 jaar']);
    expect(screen.queryByText('Vanaf 12 jaar')).not.toBeInTheDocument();
  });

  it('shows the stored Dutch defaults unchanged in Dutch', async () => {
    renderStep(await intlWrapper('nl'));

    expectTexts([...DUTCH, 'Jongeren', '12 t/m 17 jaar']);
  });
});

describe('the desktop persons section keeps the stored name for the booking', () => {
  it('names the counter after the shown text but passes the stored name on', async () => {
    const updateTraveler = vi.fn();
    renderDesktop(await intlWrapper('en'), updateTraveler);

    await userEvent.click(screen.getByRole('button', { name: 'Increase the number of Adults' }));

    expect(updateTraveler).toHaveBeenCalledWith('Volwassenen', 1);
  });
});
