import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AdminHeader from '@/components/layout/AdminHeader';

// AdminHeader reads `supabase` only inside the sign-out handler, which these
// tests never trigger — a minimal fake keeps the import from constructing a
// real browser client (which requires live Supabase env vars).
vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { signOut: vi.fn() } },
}));

// AdminHeader renders the Logo, which loads a Google font via
// next/font/google — that loader has no jsdom equivalent, so it's stubbed.
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-deca-mock' }),
}));

describe('AdminHeader CRM nav link', () => {
  const originalCrmUrl = process.env.NEXT_PUBLIC_CRM_URL;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_CRM_URL;
  });

  afterEach(() => {
    if (originalCrmUrl === undefined) {
      delete process.env.NEXT_PUBLIC_CRM_URL;
    } else {
      process.env.NEXT_PUBLIC_CRM_URL = originalCrmUrl;
    }
  });

  it('does not render a CRM link when NEXT_PUBLIC_CRM_URL is unset', () => {
    render(<AdminHeader currentPage="dashboard" />);
    expect(screen.queryByRole('link', { name: 'CRM' })).not.toBeInTheDocument();
  });

  it('does not render a CRM link when NEXT_PUBLIC_CRM_URL is an empty string', () => {
    process.env.NEXT_PUBLIC_CRM_URL = '';
    render(<AdminHeader currentPage="dashboard" />);
    expect(screen.queryByRole('link', { name: 'CRM' })).not.toBeInTheDocument();
  });

  it('renders an external CRM link when NEXT_PUBLIC_CRM_URL is set', () => {
    process.env.NEXT_PUBLIC_CRM_URL = 'https://crm.example.com';
    render(<AdminHeader currentPage="dashboard" />);

    const crmLink = screen.getByRole('link', { name: 'CRM' });
    expect(crmLink).toHaveAttribute('href', 'https://crm.example.com');
    expect(crmLink).toHaveAttribute('target', '_blank');
    expect(crmLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('positions the CRM link after Gebruikers and before Beheer', () => {
    process.env.NEXT_PUBLIC_CRM_URL = 'https://crm.example.com';
    render(<AdminHeader currentPage="dashboard" />);

    const navLabels = screen
      .getAllByRole('link')
      .map((el) => el.textContent)
      .filter((text): text is string => !!text && text.length > 0);
    const beheerButton = screen.getByRole('button', { name: /Beheer/ });

    expect(navLabels.indexOf('Gebruikers')).toBeLessThan(navLabels.indexOf('CRM'));
    expect(navLabels.indexOf('CRM')).toBeGreaterThan(-1);
    expect(beheerButton).toBeInTheDocument();
  });
});
