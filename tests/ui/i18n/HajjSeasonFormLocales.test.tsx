import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import HajjSeasonForm from '@/components/hajj/seasons/HajjSeasonForm';
import HajjSeasonPublishPanel from '@/components/hajj/seasons/HajjSeasonPublishPanel';
import HajjSectionNav from '@/components/hajj/seasons/HajjSectionNav';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the organiser's season screens in nl, en and ar. The season name and its public
// preview are data: they never change with the language.

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/organisator/hadj' }));

const FILLED = {
  ...EMPTY_SEASON_FORM_VALUES,
  label: 'Hadj 2027',
  hijriYear: '1448',
  expectedStartDate: '2027-05-01',
  expectedEndDate: '2027-05-25',
  maxPersons: '10',
};

function renderForm(wrapper: Awaited<ReturnType<typeof intlWrapper>>) {
  return render(
    <HajjSeasonForm
      initialValues={FILLED}
      submitLabel="Save"
      isSaving={false}
      serverErrors={{}}
      formError={null}
      onSubmit={vi.fn()}
    />,
    { wrapper },
  );
}

describe('season form', () => {
  it.each([
    ['nl', 'Naam', 'Verwachte begindatum', 'Niet vragen'],
    ['en', 'Name', 'Expected start date', 'Do not ask'],
    ['ar', 'الاسم', 'تاريخ البدء المتوقع', 'عدم الطلب'],
  ] as const)('shows the %s fields', async (locale, name, start, hidden) => {
    renderForm(await intlWrapper(locale));

    expect(screen.getByLabelText(name)).toHaveValue('Hadj 2027');
    expect(screen.getByLabelText(start)).toBeInTheDocument();
    expect(screen.getAllByRole('option', { name: hidden })).toHaveLength(2);
  });

  it('words the maximum number of persons with the plural of the language', async () => {
    renderForm(await intlWrapper('en'));

    expect(
      screen.getByText(
        'The main booker counts too. With 10, people can register with up to 9 co-travellers.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps number and date inputs left to right', async () => {
    renderForm(await intlWrapper('ar'));

    expect(screen.getByLabelText('تاريخ البدء المتوقع')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByLabelText('السنة الهجرية')).toHaveAttribute('dir', 'ltr');
  });
});

describe('section navigation and publication', () => {
  it('names the tabs in the language', async () => {
    render(<HajjSectionNav />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('navigation', { name: 'الحج' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'المواسم' })).toBeInTheDocument();
  });

  it('shows the status and the publish button in English', async () => {
    render(
      <HajjSeasonPublishPanel
        status="draft"
        isBusy={false}
        errorMessage={null}
        onChange={vi.fn()}
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByText('Status:')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
  });
});
