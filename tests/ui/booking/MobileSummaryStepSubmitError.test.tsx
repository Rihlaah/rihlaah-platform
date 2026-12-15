import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import MobileSummaryStep, {
  type MobileSummaryStepProps,
} from '@/components/booking/MobileSummaryStep';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function buildProps(overrides: Partial<MobileSummaryStepProps> = {}): MobileSummaryStepProps {
  return {
    aanhef: 'heer',
    setAanhef: vi.fn(),
    first_name: 'Yusuf',
    setFirstName: vi.fn(),
    last_name: 'Demo',
    setLastName: vi.fn(),
    address: 'Damrak 1',
    setAddress: vi.fn(),
    postal_code: '1012 LG',
    handlePostalCodeChange: vi.fn(),
    city: 'Amsterdam',
    setCity: vi.fn(),
    land: 'Nederland',
    setLand: vi.fn(),
    date_of_birth: '1990-01-01',
    handleBirthdateChange: vi.fn(),
    phone: '0612345678',
    setPhone: vi.fn(),
    emailadres: 'yusuf@example.test',
    setEmailadres: vi.fn(),
    paymentProvider: 'ideal',
    setPaymentProvider: vi.fn(),
    termsAccepted: true,
    setTermsAccepted: vi.fn(),
    validationErrors: {},
    setValidationErrors: vi.fn(),
    isSubmitting: false,
    isFormValid: true,
    handleSubmit: vi.fn(),
    setBookingStep: vi.fn(),
    paymentProviders: { ideal: true, cash: true },
    buttonColor: null,
    headerBackgroundColor: '#fff',
    trackEvent: vi.fn().mockResolvedValue(undefined),
    hasTrackedFormInteraction: { current: false },
    ...overrides,
  };
}

describe('MobileSummaryStep submit error (card #319)', () => {
  it('shows the error as an alert, keeps Boeken enabled and retries the submit', async () => {
    const handleSubmit = vi.fn();
    const setSubmitError = vi.fn();
    render(
      <MobileSummaryStep
        {...buildProps({
          handleSubmit,
          setSubmitError,
          submitError: 'Het starten van de betaling is mislukt. Probeer het opnieuw.',
        })}
      />,
      { wrapper },
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Het starten van de betaling is mislukt');
    expect(screen.getByRole('button', { name: 'Boeken' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(handleSubmit).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(setSubmitError).toHaveBeenCalledWith(null);
  });

  it('shows no alert without an error', () => {
    render(<MobileSummaryStep {...buildProps()} />, { wrapper });

    expect(screen.queryByRole('alert')).toBeNull();
  });
});
