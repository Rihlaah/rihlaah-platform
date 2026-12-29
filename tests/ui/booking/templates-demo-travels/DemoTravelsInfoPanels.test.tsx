import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const sanitize = vi.fn((html: string) => html.replace(/<script.*<\/script>/, ''));
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => sanitize(html) } }));

const { default: DemoTravelsInfoPanels } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsInfoPanels');

describe('DemoTravelsInfoPanels', () => {
  it('shows the sanitized trip info under "Over deze reis"', async () => {
    render(
      <DemoTravelsInfoPanels
        longInfo="<p>Tien dagen Umrah</p><script>alert(1)</script>"
        faq={null}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Over deze reis' })).toBeInTheDocument();
    expect(await screen.findByText('Tien dagen Umrah')).toBeInTheDocument();
    expect(sanitize).toHaveBeenCalledTimes(1);
    expect(document.querySelector('script')).toBeNull();
  });

  it('lists the faq as an accordion and hides tiles without content', () => {
    const { rerender } = render(
      <DemoTravelsInfoPanels
        longInfo={null}
        faq={[{ id: 'f1', question: 'Is een visum inbegrepen?', answer: 'Ja.' }]}
      />,
    );
    expect(screen.queryByRole('heading', { name: 'Over deze reis' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Veelgestelde vragen' })).toBeInTheDocument();
    expect(screen.getByText('Is een visum inbegrepen?')).toBeInTheDocument();

    rerender(<DemoTravelsInfoPanels longInfo={null} faq={[]} />);
    expect(screen.queryByRole('heading', { name: 'Veelgestelde vragen' })).toBeNull();
  });
});
