import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';

import PilgrimExtrasCell from '@/components/dashboard/PilgrimExtrasCell';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const extras = [
  { extraCode: 'dinner', extraName: 'Diner', quantity: 1 },
  { extraCode: 'bag', extraName: 'Extra bagage met een bijzonder lange naam', quantity: 3 },
];

describe('PilgrimExtrasCell', () => {
  it('renders nothing without extras', () => {
    const { container } = render(
      <PilgrimExtrasCell pilgrimName="Aisha Jansen" extras={undefined} />,
      { wrapper },
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the count and hides names until opened', async () => {
    render(<PilgrimExtrasCell pilgrimName="Aisha Jansen" extras={extras} />, { wrapper });

    expect(screen.getByRole('button', { name: /Aisha Jansen: 2/ })).toHaveTextContent('2');
    expect(screen.queryByText(/Diner/)).toBeNull();
  });

  it('lists names with quantities on click and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<PilgrimExtrasCell pilgrimName="Aisha Jansen" extras={extras} />, { wrapper });

    await user.click(screen.getByRole('button'));
    expect(screen.getByText('Diner')).toBeInTheDocument();
    expect(screen.getByText('×3')).toBeInTheDocument();
    expect(screen.getByText(/bijzonder lange naam/)).toHaveClass('break-words');

    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('pilgrim-extras-popover')).toBeNull();
  });

  it('opens on hover', async () => {
    const user = userEvent.setup();
    render(<PilgrimExtrasCell pilgrimName="Aisha Jansen" extras={extras} />, { wrapper });

    await user.hover(screen.getByRole('button'));
    expect(screen.getByTestId('pilgrim-extras-popover')).toBeInTheDocument();
  });
});
