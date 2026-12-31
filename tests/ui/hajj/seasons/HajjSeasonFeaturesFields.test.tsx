import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import HajjSeasonFeaturesFields from '@/components/hajj/seasons/HajjSeasonFeaturesFields';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// The optional parts of a season, one switch each; the packages overview is one of them.

describe('HajjSeasonFeaturesFields', () => {
  it('switches the packages overview on the public page on', async () => {
    const onChange = vi.fn();
    render(
      <HajjSeasonFeaturesFields
        values={EMPTY_SEASON_FORM_VALUES}
        errors={{}}
        onChange={onChange}
      />,
      { wrapper: await intlWrapper('nl') },
    );

    const packages = screen.getByRole('switch', { name: /Pakkettenoverzicht op de pagina/ });
    expect(packages).not.toBeChecked();
    await userEvent.click(packages);

    expect(onChange).toHaveBeenCalledWith({
      features: { ...EMPTY_SEASON_FORM_VALUES.features, packages: true },
    });
  });
});
