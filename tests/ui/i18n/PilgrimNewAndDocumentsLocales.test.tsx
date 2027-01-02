import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import DocumentUploadForm from '@/components/documents/DocumentUploadForm';
import PassportPhotoGuidelines from '@/components/passport-photo/PassportPhotoGuidelines';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuwePelgrimPage from '@/app/dashboard/organisator/pelgrims/nieuw/page';

// Card #703: the new pilgrim form and the document upload form in nl, en, ar.

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/useOrganizationSpokenLanguages', () => ({
  useOrganizationSpokenLanguages: () => ['nl', 'ar', 'sw'],
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({
    ensureSession: async () => true,
    handleSessionExpired: () => undefined,
  }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));

async function renderNewPilgrim(locale: 'nl' | 'en' | 'ar') {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <NieuwePelgrimPage />
    </QueryClientProvider>,
    { wrapper: await intlWrapper(locale) },
  );
}

describe('new pilgrim form', () => {
  it('keeps the Dutch copy and stored values', async () => {
    await renderNewPilgrim('nl');
    expect(screen.getByText('Nieuwe pelgrim')).toBeInTheDocument();
    expect(screen.getByText('Voornaam *')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Broer/Zus' })).toHaveValue('Broer/Zus');
    expect(screen.getByRole('button', { name: 'Aanmaken' })).toBeInTheDocument();
  });

  it('speaks English and keeps stored option values', async () => {
    await renderNewPilgrim('en');
    expect(screen.getByText('New pilgrim')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Brother/Sister' })).toHaveValue('Broer/Zus');
    expect(screen.getByRole('option', { name: 'Dutch (Nederlands)' })).toHaveValue('nl');
    expect(screen.getByRole('option', { name: 'Swahili (Kiswahili)' })).toHaveValue('sw');
  });

  it('speaks Arabic', async () => {
    await renderNewPilgrim('ar');
    expect(screen.getByText('مسافر جديد')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'الأخ أو الأخت' })).toHaveValue('Broer/Zus');
  });
});

describe('document upload form', () => {
  const props = {
    typeOptions: [{ value: 'paspoort', label: 'Paspoort' }],
    accept: '.pdf',
    uploading: false,
    onUpload: vi.fn(),
    onCancel: vi.fn(),
  };

  it.each([
    ['nl', 'Nieuw document uploaden', 'JPG, PNG, HEIC of PDF, maximaal 4 MB'],
    ['en', 'Upload new document', 'JPG, PNG, HEIC or PDF, maximum 4 MB'],
    ['ar', 'رفع مستند جديد', 'JPG أو PNG أو HEIC أو PDF، بحد أقصى 4 ميغابايت'],
  ] as const)('shows the %s copy', async (locale, title, hint) => {
    render(<DocumentUploadForm {...props} />, { wrapper: await intlWrapper(locale) });
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(hint)).toBeInTheDocument();
  });
});

describe('passport photo guidelines', () => {
  it.each([
    ['nl', 'Richtlijnen voor de pasfoto', 'De foto is maximaal 6 maanden oud.'],
    ['en', 'Passport photo guidelines', 'The photo is at most 6 months old.'],
    ['ar', 'إرشادات الصورة الشخصية', 'يجب ألا يزيد عمر الصورة عن 6 أشهر.'],
  ] as const)('shows the %s copy', async (locale, title, rule) => {
    render(<PassportPhotoGuidelines />, { wrapper: await intlWrapper(locale) });
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByText(rule)).toBeInTheDocument();
  });
});
