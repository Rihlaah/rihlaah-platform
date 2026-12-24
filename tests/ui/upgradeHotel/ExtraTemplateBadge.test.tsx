import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ExtraTemplateBadge } from '@/components/organizer/upgrade-hotel/ExtraTemplateStatus';

import { intlWrapper } from '../../stubs/intl-wrapper';

describe('an organisation extra next to an upgrade template (card #801)', () => {
  it('says which extras can be booked', async () => {
    const wrapper = await intlWrapper('nl');
    render(
      <>
        <ExtraTemplateBadge extra={{ category: 'hotel_upgrade' }} />
        <ExtraTemplateBadge extra={{ category: 'dinner' }} />
      </>,
      { wrapper },
    );

    expect(screen.getByText('Niet boekbaar')).toBeInTheDocument();
    expect(screen.getByText('Boekbaar')).toBeInTheDocument();
  });
});
