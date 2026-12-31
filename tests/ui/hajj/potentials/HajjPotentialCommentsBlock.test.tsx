import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjPotentialCommentsBlock from '@/components/hajj/potentials/HajjPotentialCommentsBlock';

import { potentialDetail } from '../../../stubs/hajj-potential';
import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #860: the comments of the potential on the registration page, read only.

describe('HajjPotentialCommentsBlock', () => {
  it('shows nothing without comments', async () => {
    const { container } = render(<HajjPotentialCommentsBlock comments={[]} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(container).toBeEmptyDOMElement();
  });

  it('lists them without a way to change them', async () => {
    render(<HajjPotentialCommentsBlock comments={potentialDetail().comments} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByText('Gebeld')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
