import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import PaymentReminderDaysRow from '@/components/organizer/PaymentReminderDaysRow';

describe('PaymentReminderDaysRow (card #608)', () => {
  it('shows the trip value under its label', () => {
    render(<PaymentReminderDaysRow value={10} saving={false} onChange={vi.fn()} />);
    expect(screen.getByText('Betaalherinnering (dagen voor vertrek)')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
  });

  it('shows 21 when the trip has no value', () => {
    render(<PaymentReminderDaysRow value={null} saving={false} onChange={vi.fn()} />);
    expect(screen.getByText('21')).toBeInTheDocument();
  });

  it('reports -1 and +1 clicks', async () => {
    const onChange = vi.fn();
    render(<PaymentReminderDaysRow value={21} saving={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Betaalherinnering verlagen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Betaalherinnering verhogen' }));
    expect(onChange.mock.calls).toEqual([[-1], [1]]);
  });

  it('disables the buttons while saving', () => {
    render(<PaymentReminderDaysRow value={21} saving onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Betaalherinnering verhogen' })).toBeDisabled();
  });
});
