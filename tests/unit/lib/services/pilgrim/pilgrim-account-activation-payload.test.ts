import { describe, expect, it } from 'vitest';

// The service transitively imports `@/lib/email` (Resend) at module load.
// Provide a key so no real client is constructed during the dynamic import.
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const branding = {
  logoUrl: 'https://cdn.rihlaah.com/org-logo.png',
  headerBackgroundColor: '#123456',
  buttonColor: '#654321',
  companyName: 'Test Reisbureau',
  companyEmail: 'info@test.nl',
  companyPhone: '+31612345678',
};

describe('buildPilgrimActivationEmailPayload', () => {
  it('formats the trip dates to nl-NL display strings and forces isOrganizer:false', async () => {
    const { buildPilgrimActivationEmailPayload } =
      await import('@/lib/services/pilgrim/pilgrim-account-service');

    const payload = buildPilgrimActivationEmailPayload({
      email: 'pilgrim@test.nl',
      firstName: 'Amina',
      tripName: 'Umrah Reis',
      tripStartDate: '2026-03-12',
      tripEndDate: '2026-03-22',
      activationLink: 'https://app.rihlaah.com/activate?token=abc',
      organizationId: 'org-1',
      branding,
    });

    expect(payload.tripName).toBe('Umrah Reis');
    expect(payload.tripStartDate).toBe('12 maart 2026');
    expect(payload.tripEndDate).toBe('22 maart 2026');
    expect(payload.tripStartDateValue).toBe('2026-03-12');
    expect(payload.tripEndDateValue).toBe('2026-03-22');
    expect(payload.isOrganizer).toBe(false);
    expect(payload.activationLink).toBe('https://app.rihlaah.com/activate?token=abc');
  });

  it('degrades gracefully (no date strings) when a trip date is missing', async () => {
    const { buildPilgrimActivationEmailPayload } =
      await import('@/lib/services/pilgrim/pilgrim-account-service');

    const payload = buildPilgrimActivationEmailPayload({
      email: 'pilgrim@test.nl',
      firstName: 'Amina',
      tripName: 'uw reis',
      tripStartDate: null,
      tripEndDate: null,
      activationLink: 'https://app.rihlaah.com/activate?token=abc',
      organizationId: 'org-1',
      branding,
    });

    expect(payload.tripName).toBe('uw reis');
    expect(payload.tripStartDate).toBeUndefined();
    expect(payload.tripEndDate).toBeUndefined();
    expect(payload.isOrganizer).toBe(false);
  });

  it('hands over no first name when none is known (the mail writes the stand-in)', async () => {
    const { buildPilgrimActivationEmailPayload } =
      await import('@/lib/services/pilgrim/pilgrim-account-service');

    const payload = buildPilgrimActivationEmailPayload({
      email: 'pilgrim@test.nl',
      firstName: '',
      tripName: 'uw reis',
      tripStartDate: null,
      tripEndDate: null,
      activationLink: 'https://app.rihlaah.com/activate?token=abc',
      organizationId: 'org-1',
      branding,
    });

    expect(payload.firstName).toBeNull();
  });
});
