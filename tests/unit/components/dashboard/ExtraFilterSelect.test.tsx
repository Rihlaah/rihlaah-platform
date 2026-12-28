import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import ExtraFilterSelect from '@/components/dashboard/ExtraFilterSelect';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const options = [
  { value: 'dinner', label: 'Diner (38)' },
  { value: 'bag', label: 'Extra bagage met een bijzonder lange naam (4)' },
];

describe('ExtraFilterSelect', () => {
  it('lists all extras with counts and wrapping labels', async () => {
    const user = userEvent.setup();
    render(<ExtraFilterSelect options={options} value={null} onChange={vi.fn()} />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Extra' }));

    expect(screen.getByRole('button', { name: 'Diner (38)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /lange naam \(4\)/ })).toHaveClass('break-words');
  });

  it('shows the whole name of the chosen extra, wrapping', () => {
    render(<ExtraFilterSelect options={options} value="bag" onChange={vi.fn()} />, { wrapper });

    const chosen = screen.getByText(/lange naam \(4\)/);
    expect(chosen).toHaveClass('min-w-0', 'break-words');
    expect(chosen).not.toHaveClass('truncate');
  });

  it('reports the chosen extra and clears with "Alle extra’s"', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ExtraFilterSelect options={options} value="dinner" onChange={onChange} />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Extra' }));
    await user.click(
      screen.getByRole('button', { name: 'Extra bagage met een bijzonder lange naam (4)' }),
    );
    expect(onChange).toHaveBeenLastCalledWith('bag');

    await user.click(screen.getByRole('button', { name: 'Extra' }));
    await user.click(screen.getByRole('button', { name: 'Alle extra’s' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
