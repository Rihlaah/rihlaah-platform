import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjSectionNav from '@/components/hajj/seasons/HajjSectionNav';

import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

// Card #683: the three tabs of the Hajj section. The detail page of a registration belongs to
// "Aanmeldingen", every page under /seizoenen to "Seizoenen", every page under /analytics to "Analytics".

const mocks = vi.hoisted(() => ({ pathname: { value: '' } }));

vi.mock('next/navigation', () => ({ usePathname: () => mocks.pathname.value }));

function activeLinkAt(pathname: string): string | null {
  mocks.pathname.value = pathname;
  render(<HajjSectionNav />);
  const active = screen.getAllByRole('link').filter((link) => link.hasAttribute('aria-current'));
  return active.length === 1 ? (active[0].textContent ?? null) : null;
}

beforeEach(() => {
  mocks.pathname.value = '';
});

describe('HajjSectionNav', () => {
  // jsdom has no layout: this holds the classes that keep four tabs from widening a phone page.
  it('keeps the tabs in a row that scrolls by itself, so the page does not', () => {
    mocks.pathname.value = '/dashboard/organisator/hadj';
    render(<HajjSectionNav />);

    const tabs = screen.getAllByRole('link');
    expect(tabs).toHaveLength(4);
    expect(tabs[0]!.parentElement).toHaveClass('overflow-x-auto');
    tabs.forEach((tab) => expect(tab).toHaveClass('shrink-0', 'whitespace-nowrap'));
  });

  it('links to the registrations and to the seasons', () => {
    mocks.pathname.value = '/dashboard/organisator/hadj';
    render(<HajjSectionNav />);

    expect(screen.getByRole('link', { name: 'Aanmeldingen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj',
    );
    expect(screen.getByRole('link', { name: 'Seizoenen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen',
    );
  });

  it('marks Aanmeldingen on the list and on the detail page of a registration', () => {
    expect(activeLinkAt('/dashboard/organisator/hadj')).toBe('Aanmeldingen');
  });

  it('marks Aanmeldingen on a registration detail page', () => {
    expect(activeLinkAt('/dashboard/organisator/hadj/registraties/abc')).toBe('Aanmeldingen');
  });

  it('marks Seizoenen on the list, the new form and the edit page', () => {
    expect(activeLinkAt('/dashboard/organisator/hadj/seizoenen')).toBe('Seizoenen');
  });

  it('marks Seizoenen on the form pages', () => {
    expect(activeLinkAt('/dashboard/organisator/hadj/seizoenen/nieuw')).toBe('Seizoenen');
  });

  it('links to the analytics page', () => {
    mocks.pathname.value = '/dashboard/organisator/hadj';
    render(<HajjSectionNav />);

    expect(screen.getByRole('link', { name: 'Analytics' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/analytics',
    );
  });

  it('marks Analytics, and only Analytics, on the analytics page', () => {
    expect(activeLinkAt('/dashboard/organisator/hadj/analytics')).toBe('Analytics');
  });

  // Card #766: the Hajj trips of the organisation.
  it('links to the Hajj trips', () => {
    mocks.pathname.value = '/dashboard/organisator/hadj';
    render(<HajjSectionNav />);

    expect(screen.getByRole('link', { name: 'Hadj-reizen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/reizen',
    );
  });

  it('marks Hadj-reizen, and only Hadj-reizen, on the trips page', () => {
    expect(activeLinkAt('/dashboard/organisator/hadj/reizen')).toBe('Hadj-reizen');
  });

  it('shows the trips tab alone when the module is off', () => {
    mocks.pathname.value = '/dashboard/organisator/hadj/reizen';
    render(<HajjSectionNav tripsOnly />);

    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Hadj-reizen']);
  });
});
