import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TripVideoAddControl from '@/components/organizer/booking-settings/TripVideoAddControl';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

// Card #757: adding the one YouTube video of a trip, next to "Add cover photos".

const WATCH_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

async function renderControl(
  props: Partial<React.ComponentProps<typeof TripVideoAddControl>> = {},
) {
  const onAdd = vi.fn();
  render(<TripVideoAddControl disabled={false} onAdd={onAdd} {...props} />, {
    wrapper: await intlWrapper('en'),
  });
  return { onAdd, user: userEvent.setup() };
}

describe('TripVideoAddControl', () => {
  it('shows only the Add video button at first', async () => {
    await renderControl();

    expect(screen.getByRole('button', { name: 'Add video' })).toBeEnabled();
    expect(screen.queryByLabelText('YouTube link')).toBeNull();
  });

  it('is disabled when the trip already has a video', async () => {
    await renderControl({ disabled: true });

    expect(screen.getByRole('button', { name: 'Add video' })).toBeDisabled();
  });

  it('reveals the form in place and hands the normalised watch address on', async () => {
    const { onAdd, user } = await renderControl();

    await user.click(screen.getByRole('button', { name: 'Add video' }));
    await user.type(screen.getByLabelText('YouTube link'), 'https://youtu.be/dQw4w9WgXcQ');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(onAdd).toHaveBeenCalledWith(WATCH_URL);
    expect(screen.queryByLabelText('YouTube link')).toBeNull();
  });

  it('refuses a link that is not a YouTube link and adds nothing', async () => {
    const { onAdd, user } = await renderControl();

    await user.click(screen.getByRole('button', { name: 'Add video' }));
    await user.type(screen.getByLabelText('YouTube link'), 'https://evil.example/x');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('This is not a valid YouTube link');
    expect(screen.getByLabelText('YouTube link')).toBeInvalid();
  });

  it('closes the form on Cancel without adding', async () => {
    const { onAdd, user } = await renderControl();

    await user.click(screen.getByRole('button', { name: 'Add video' }));
    await user.type(screen.getByLabelText('YouTube link'), WATCH_URL);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('YouTube link')).toBeNull();
  });
});
