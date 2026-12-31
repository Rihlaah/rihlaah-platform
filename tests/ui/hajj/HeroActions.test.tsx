import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HeroActions from '@/components/hajj/landing/HeroActions';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';

function viewWith(communityUrl: string | null, orgSlug = 'other-travel'): PublicHajjSeasonView {
  return {
    organization: { slug: orgSlug },
    season: { communityUrl, slug: 'hadj-2027' },
    registrationState: 'open',
  } as PublicHajjSeasonView;
}

describe('Hajj WhatsApp action', () => {
  it('calls a WhatsApp channel a channel, with the supplied channel name', async () => {
    const url = 'https://whatsapp.com/channel/0029VbEHYjUJpe8oqsIlKv43';
    render(<HeroActions view={viewWith(url)} />, { wrapper: await intlWrapper('nl') });
    const link = screen.getByRole('link', { name: 'Volg ons WhatsApp-kanaal' });
    expect(link).toHaveAttribute('href', url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByText('WhatsApp-community')).not.toBeInTheDocument();
  });

  it('keeps the community label for group links', async () => {
    render(<HeroActions view={viewWith('https://chat.whatsapp.com/example')} />, {
      wrapper: await intlWrapper('nl'),
    });
    expect(screen.getByRole('link', { name: 'WhatsApp-community' })).toBeInTheDocument();
  });

  it('hides the WhatsApp action without a URL', async () => {
    render(<HeroActions view={viewWith(null)} />, { wrapper: await intlWrapper('nl') });
    expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });
});

describe('Hajj webinar action', () => {
  it('opens the webinar page of the website in the same tab, after the WhatsApp button', async () => {
    render(<HeroActions view={viewWith('https://chat.whatsapp.com/example', 'celebrity-hajj')} />, {
      wrapper: await intlWrapper('nl'),
    });
    const link = screen.getByRole('link', { name: 'Webinar terugkijken' });
    expect(link).toHaveAttribute('href', 'https://celebrityhajj.nl/webinars/');
    expect(link).not.toHaveAttribute('target');
    expect(screen.getAllByRole('link').map((action) => action.textContent)).toEqual([
      'Aanmelden',
      'WhatsApp-community',
      'Webinar terugkijken',
    ]);
  });

  it('stays visible when registration is closed and there is no community', async () => {
    const view = { ...viewWith(null, 'celebrity-hajj'), registrationState: 'closed' as const };
    render(<HeroActions view={view} />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByRole('link', { name: 'Webinar terugkijken' })).toBeInTheDocument();
  });

  it('is hidden for an organization without a webinar page', async () => {
    render(<HeroActions view={viewWith(null)} />, { wrapper: await intlWrapper('nl') });
    expect(screen.queryByRole('link', { name: 'Webinar terugkijken' })).not.toBeInTheDocument();
  });
});

describe('Hajj packages action', () => {
  const withPackages = (view: PublicHajjSeasonView) => ({
    ...view,
    packages: { currency: 'SAR' as const, roomTypes: [], items: [] },
  });

  it('jumps to the packages overview, right after "Aanmelden"', async () => {
    const view = withPackages(viewWith('https://chat.whatsapp.com/example'));
    render(<HeroActions view={view} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByRole('link', { name: 'Pakketten bekijken' })).toHaveAttribute(
      'href',
      '#pakketten',
    );
    expect(screen.getAllByRole('link').map((action) => action.textContent)).toEqual([
      'Aanmelden',
      'Pakketten bekijken',
      'WhatsApp-community',
    ]);
  });

  it('stays when registration is closed and there is nothing else', async () => {
    const view = withPackages({ ...viewWith(null), registrationState: 'closed' as const });
    render(<HeroActions view={view} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByRole('link', { name: 'Pakketten bekijken' })).toBeInTheDocument();
  });

  it('is left out without an overview', async () => {
    render(<HeroActions view={viewWith(null)} />, { wrapper: await intlWrapper('nl') });

    expect(screen.queryByRole('link', { name: 'Pakketten bekijken' })).not.toBeInTheDocument();
  });
});
