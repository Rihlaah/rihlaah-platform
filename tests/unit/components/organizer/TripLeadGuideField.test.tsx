import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import TripLeadGuideField from '@/components/organizer/TripLeadGuideField';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const GUIDES = [
  { id: 'guide-1', organization_id: 'org-1', first_name: 'Yusuf', last_name: 'Bakker' },
  { id: 'guide-2', organization_id: 'org-1', first_name: 'Amina', last_name: 'Jansen' },
];

vi.mock('@/lib/database', () => ({
  guideService: { getByOrganizationId: vi.fn(async () => GUIDES) },
}));

async function renderField(leadGuideId: string | null, disabled = false) {
  const onChange = vi.fn();
  render(
    <TripLeadGuideField
      organizationId="org-1"
      leadGuideId={leadGuideId}
      disabled={disabled}
      onChange={onChange}
    />,
    { wrapper },
  );
  await screen.findByRole('option', { name: 'Yusuf Bakker' });
  return { onChange, select: screen.getByLabelText(/Hoofdbegeleider/) };
}

// Card #604: a guide can be added to a trip created without one.
describe('TripLeadGuideField', () => {
  it('starts on "Geen begeleider" for a trip without a guide', async () => {
    const { select } = await renderField(null);

    expect(select).toHaveValue('');
    expect(screen.getByText('(optioneel)')).toBeInTheDocument();
  });

  it('adds a guide with its display name', async () => {
    const { onChange, select } = await renderField(null);

    fireEvent.change(select, { target: { value: 'guide-2' } });

    expect(onChange).toHaveBeenCalledWith({
      lead_guide_id: 'guide-2',
      guides_info: 'Amina Jansen',
    });
  });

  it('sends nulls when "Geen begeleider" is chosen', async () => {
    const { onChange, select } = await renderField('guide-1');

    fireEvent.change(select, { target: { value: '' } });

    expect(onChange).toHaveBeenCalledWith({ lead_guide_id: null, guides_info: null });
  });

  it('is locked on an archived trip', async () => {
    const { select } = await renderField('guide-1', true);

    expect(select).toBeDisabled();
  });
});

const HEAD_COPY = [
  {
    locale: 'nl',
    label: 'Hoofdbegeleider',
    help: 'Deze begeleider leidt de reis, kan de hele reis in de app zien en wordt aan de pelgrims getoond als hoofdbegeleider. Kies je niemand, dan is de eerste begeleider van de eerste groep de hoofdbegeleider.',
  },
  {
    locale: 'en',
    label: 'Lead guide',
    help: 'This guide leads the trip, can see the whole trip in the app and is shown to the pilgrims as lead guide. If you choose nobody, the first guide of the first group is the lead guide.',
  },
  {
    locale: 'ar',
    label: 'المرشد الرئيسي',
    help: 'هذا المرشد يقود الرحلة، ويمكنه رؤية الرحلة كاملة في التطبيق، ويظهر للمعتمرين بصفته المرشد الرئيسي. إذا لم تختر أحدا، فسيكون أول مرشد في المجموعة الأولى هو المرشد الرئيسي.',
  },
] as const;

describe('TripLeadGuideField head begeleider copy', () => {
  it.each(HEAD_COPY)('names the field and explains it in $locale', async (copy) => {
    render(<TripLeadGuideField organizationId="org-1" leadGuideId={null} onChange={vi.fn()} />, {
      wrapper: await intlWrapper(copy.locale),
    });
    await screen.findByRole('option', { name: 'Yusuf Bakker' });

    const select = screen.getByLabelText(new RegExp(copy.label));

    expect(select).toHaveAccessibleDescription(copy.help);
  });
});
