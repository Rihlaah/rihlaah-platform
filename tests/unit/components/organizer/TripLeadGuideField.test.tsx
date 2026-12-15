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
  return { onChange, select: screen.getByLabelText(/Begeleider/) };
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
