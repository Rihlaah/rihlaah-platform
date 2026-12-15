import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { StepNavigation } from '@/components/hajj/guide/StepActions';

import { intlWrapper } from '../stubs/intl-wrapper';

// Card #683: guide step 1 has no "Gelukt, volgende stap" until this device registered, so the
// form's own button is the only way on.
describe('Hajj guide step navigation', () => {
  const handlers = { onPrevious: vi.fn(), onComplete: vi.fn() };

  it('shows the next button with a label', async () => {
    render(<StepNavigation isFirst nextLabel="Gelukt, volgende stap" {...handlers} />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(screen.getByRole('button', { name: 'Gelukt, volgende stap →' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Vorige' })).toBeDisabled();
  });

  it('shows nothing on the first step without a next label', async () => {
    const { container } = render(<StepNavigation isFirst nextLabel={null} {...handlers} />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps Vorige on a later step without a next label', async () => {
    render(<StepNavigation isFirst={false} nextLabel={null} {...handlers} />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(screen.getByRole('button', { name: '← Vorige' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Gelukt/ })).not.toBeInTheDocument();
  });
});
