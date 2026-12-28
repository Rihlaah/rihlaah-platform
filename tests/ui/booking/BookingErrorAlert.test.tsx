import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import BookingErrorAlert from '@/components/booking/BookingErrorAlert';

import { intlRenderers } from '../../stubs/intl-render';

const { render } = intlRenderers();

describe('BookingErrorAlert (card #319)', () => {
  it('announces the message as an alert', () => {
    render(<BookingErrorAlert message="Mislukt" onRetry={vi.fn()} onDismiss={vi.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Mislukt');
  });

  it('calls onRetry from "Opnieuw proberen" and onDismiss from "Sluiten"', async () => {
    const onRetry = vi.fn();
    const onDismiss = vi.fn();
    render(<BookingErrorAlert message="Mislukt" onRetry={onRetry} onDismiss={onDismiss} />);

    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sluiten' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
