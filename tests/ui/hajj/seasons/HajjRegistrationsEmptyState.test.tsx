import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjRegistrationsEmptyState from '@/components/hajj/dashboard/HajjRegistrationsEmptyState';

import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

// Card #683: an organisation without a season is sent to the form for a new one.

describe('HajjRegistrationsEmptyState', () => {
  it('links to a new season when the organisation has none', () => {
    render(<HajjRegistrationsEmptyState kind="no-season" />);

    expect(screen.getByText('Deze organisatie heeft nog geen Hadj-seizoen.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nieuw seizoen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/nieuw',
    );
  });

  it('has no link when the season exists but nothing was found', () => {
    render(<HajjRegistrationsEmptyState kind="no-results" search="aisha" />);

    expect(screen.queryByRole('link')).toBeNull();
  });
});
