import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjWebinarsPage from '@/components/hajj/webinars/HajjWebinarsPage';

const VIDEO_URL = 'https://example.test/webinar.mp4';
const HEADING = 'Webinar hadj 2027 - 27-12-2026';

function renderPage() {
  render(
    <HajjWebinarsPage
      seasonPath="/hadj/hadj-2027"
      webinars={[
        {
          orgSlug: 'celebrity-hajj',
          seasonSlug: 'hadj-2027',
          title: 'Webinar hadj 2027',
          date: '2026-12-27',
          videoUrl: VIDEO_URL,
        },
      ]}
    />,
  );
}

describe('HajjWebinarsPage', () => {
  it('shows the title with its date and a link back to the hadj page', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 2, name: HEADING })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terug naar de hadj-pagina' })).toHaveAttribute(
      'href',
      '/hadj/hadj-2027',
    );
  });

  it('plays inline with controls, loads only metadata and never starts by itself', () => {
    renderPage();
    const player = screen.getByLabelText(HEADING);
    expect(player).toHaveAttribute('src', VIDEO_URL);
    expect(player).toHaveAttribute('controls');
    expect(player).toHaveAttribute('playsinline');
    expect(player).toHaveAttribute('preload', 'metadata');
    expect(player).not.toHaveAttribute('autoplay');
  });

  it('explains it when the video cannot be loaded', () => {
    renderPage();
    fireEvent.error(screen.getByLabelText(HEADING));
    expect(screen.getByRole('alert')).toHaveTextContent('De video kan niet worden geladen.');
    expect(screen.queryByLabelText(HEADING)).not.toBeInTheDocument();
  });
});
