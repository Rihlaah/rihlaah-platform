import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HeroActions from '@/components/hajj/landing/HeroActions';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

function viewWith(communityUrl: string | null): PublicHajjSeasonView {
  return { season: { communityUrl }, registrationState: 'open' } as PublicHajjSeasonView;
}

describe('Hajj WhatsApp action', () => {
  it('calls a WhatsApp channel a channel, with the supplied channel name', () => {
    const url = 'https://whatsapp.com/channel/0029VbEHYjUJpe8oqsIlKv43';
    render(<HeroActions view={viewWith(url)} />);
    const link = screen.getByRole('link', { name: 'Volg ons WhatsApp-kanaal' });
    expect(link).toHaveAttribute('href', url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByText('WhatsApp-community')).not.toBeInTheDocument();
  });

  it('keeps the community label for group links', () => {
    render(<HeroActions view={viewWith('https://chat.whatsapp.com/example')} />);
    expect(screen.getByRole('link', { name: 'WhatsApp-community' })).toBeInTheDocument();
  });

  it('hides the WhatsApp action without a URL', () => {
    render(<HeroActions view={viewWith(null)} />);
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });
});
