import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TripVideoUrlField from '@/components/organizer/booking-settings/TripVideoUrlField';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

// Card #757: the YouTube link of a trip, edited in the gallery photos card.

const WATCH_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

async function renderField(props: Partial<React.ComponentProps<typeof TripVideoUrlField>> = {}) {
  const onConfigChange = vi.fn();
  render(
    <TripVideoUrlField
      isEditing
      savedConfig={{}}
      editConfig={{}}
      onConfigChange={onConfigChange}
      {...props}
    />,
    { wrapper: await intlWrapper('en') },
  );
  return { onConfigChange };
}

describe('TripVideoUrlField', () => {
  it('shows the saved link as a link when viewing', async () => {
    await renderField({ isEditing: false, savedConfig: { video_url: WATCH_URL } });

    expect(screen.getByText('Video (YouTube link)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: WATCH_URL })).toHaveAttribute('href', WATCH_URL);
  });

  it('says there is no video when viewing a trip without one', async () => {
    await renderField({ isEditing: false });

    expect(screen.getByText('No video')).toBeInTheDocument();
  });

  it('does not make a link of a saved value that does not parse', async () => {
    await renderField({ isEditing: false, savedConfig: { video_url: 'javascript:alert(1)' } });

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('No video')).toBeInTheDocument();
  });

  it('hands every typed character to the config as a draft that keeps the other keys', async () => {
    const user = userEvent.setup();
    const { onConfigChange } = await renderField();

    await user.type(screen.getByLabelText('Video (YouTube link)'), 'h');

    const update = onConfigChange.mock.calls.at(-1)![0] as (config: unknown) => unknown;
    expect(update({ promotion_label: 'Deal' })).toEqual({
      promotion_label: 'Deal',
      video_url: 'h',
    });
  });

  it('explains a link that is not a YouTube link', async () => {
    await renderField({ editConfig: { video_url: 'https://evil.example/x' } });

    expect(screen.getByRole('alert')).toHaveTextContent('This is not a valid YouTube link');
    expect(screen.getByLabelText('Video (YouTube link)')).toBeInvalid();
  });

  it('shows no complaint for an accepted or empty link', async () => {
    await renderField({ editConfig: { video_url: 'https://youtu.be/dQw4w9WgXcQ' } });

    expect(screen.queryByRole('alert')).toBeNull();
  });
});
