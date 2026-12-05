import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { StepNavigation } from '@/components/hajj/guide/StepActions';

// Card #683: guide step 1 has no "Gelukt, volgende stap" until this device registered, so the
// form's own button is the only way on.
describe('Hajj guide step navigation', () => {
  const handlers = { onPrevious: vi.fn(), onComplete: vi.fn() };

  it('shows the next button with a label', () => {
    render(<StepNavigation isFirst nextLabel="Gelukt, volgende stap" {...handlers} />);
    expect(screen.getByRole('button', { name: 'Gelukt, volgende stap →' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Vorige' })).toBeDisabled();
  });

  it('shows nothing on the first step without a next label', () => {
    const { container } = render(<StepNavigation isFirst nextLabel={null} {...handlers} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps Vorige on a later step without a next label', () => {
    render(<StepNavigation isFirst={false} nextLabel={null} {...handlers} />);
    expect(screen.getByRole('button', { name: '← Vorige' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Gelukt/ })).not.toBeInTheDocument();
  });
});
