import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

// On the server DOMPurify has no DOM and `sanitize` is missing; the panel
// must not call it until the pilgrim opens the card.
const sanitize = vi.fn((html: string) => html.replace(/<script.*<\/script>/, ''));
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => sanitize(html) } }));

const { default: DemoTravelsInfoPanels } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsInfoPanels');

describe('DemoTravelsInfoPanels', () => {
  it('sanitizes the trip info only once the card is opened', async () => {
    render(
      <DemoTravelsInfoPanels
        longInfo="<p>Tien dagen Umrah</p><script>alert(1)</script>"
        faq={null}
      />,
    );
    expect(sanitize).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Reisinformatie' }));

    expect(sanitize).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Tien dagen Umrah')).toBeInTheDocument();
  });

  it('lists the faq questions and hides cards without content', async () => {
    render(
      <DemoTravelsInfoPanels
        longInfo={null}
        faq={[{ id: 'f1', question: 'Is een visum inbegrepen?', answer: 'Ja.' }]}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Reisinformatie' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Veelgestelde vragen' }));

    expect(screen.getByText('Is een visum inbegrepen?')).toBeInTheDocument();
  });
});
