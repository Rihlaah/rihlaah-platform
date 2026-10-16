import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));
vi.mock('next/font/local', () => ({
  default: () => ({ className: 'metropolis-mock' }),
}));
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomCancelTemplate: () => null,
}));

// Stand-in that exposes the props the cancel page hands to OrgAnalytics.
vi.mock('@/components/booking/OrgAnalytics', () => ({
  default: function OrgAnalyticsMock(props: {
    gaMeasurementId: string | null;
    gtmContainerId: string | null;
    nonce?: string;
  }) {
    return (
      <div
        data-testid="org-analytics"
        data-gtm={props.gtmContainerId ?? ''}
        data-ga={props.gaMeasurementId ?? ''}
        data-nonce={props.nonce ?? ''}
      />
    );
  },
}));

const { CancelPageWithAnalytics } = await import('@/app/(public)/booking/cancel/BookingCancelPage');

describe('CancelPageWithAnalytics', () => {
  it('renders OrgAnalytics with the org config and CSP nonce before the page', () => {
    const { container } = render(
      <CancelPageWithAnalytics
        analyticsConfig={{ gaMeasurementId: null, gtmContainerId: 'GTM-NJSJVZTD' }}
        cspNonce="nonce-abc"
        pageContent={<main>cancel page</main>}
      />,
    );

    const analytics = screen.getByTestId('org-analytics');
    expect(analytics).toHaveAttribute('data-gtm', 'GTM-NJSJVZTD');
    expect(analytics).toHaveAttribute('data-nonce', 'nonce-abc');
    expect(container.firstElementChild).toBe(analytics);
    expect(screen.getByText('cancel page')).toBeInTheDocument();
  });
});
