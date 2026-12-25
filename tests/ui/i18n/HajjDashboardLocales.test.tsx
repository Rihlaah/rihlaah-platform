import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import HajjDocumentsBlock from '@/components/hajj/dashboard/HajjDocumentsBlock';
import HajjListPagination from '@/components/hajj/dashboard/HajjListPagination';
import HajjRegistrationFacts from '@/components/hajj/dashboard/HajjRegistrationFacts';
import HajjRegistrationsEmptyState from '@/components/hajj/dashboard/HajjRegistrationsEmptyState';
import HajjRegistrationsTable from '@/components/hajj/dashboard/HajjRegistrationsTable';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type {
  HajjRegistrationDetail,
  HajjRegistrationListRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #703: the organiser's Hajj registrations screens in nl, en and ar. Names, numbers, e-mail
// addresses and the season name are data and stay as they are.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  uploadHajjRegistrationDocument: vi.fn(),
}));
vi.mock('@/lib/repositories/secure-document-repository', () => ({
  viewDocument: vi.fn(),
  SecureDocumentError: class extends Error {},
}));
vi.mock('@/components/hajj/photo-tool/HajjPhotoTool', () => ({ default: () => null }));

const ROW: HajjRegistrationListRow = {
  id: 'reg-1',
  registrationNumber: 'HAJ-2027-05-0001',
  name: 'Aisha Jansen',
  email: 'aisha@example.com',
  phone: '0612345678',
  companionCount: 2,
  hasPhoto: true,
  hasPassportCopy: false,
  createdAt: '2026-12-01T10:30:00Z',
  status: 'new',
  packageName: null,
  missing: [],
  changedByCustomer: false,
  packageRequestSentAt: null,
  reminderCount: 0,
  submittedAt: null,
};

const REGISTRATION: HajjRegistrationDetail = {
  id: 'r-1',
  registrationNumber: 'HJ-0001',
  season: { id: 's-1', slug: '2027', name: 'Hajj 2027' },
  createdAt: '2026-12-01T10:00:00Z',
  consentAt: null,
  companionCount: 2,
  contact: { firstName: 'Jan', lastName: 'Jansen', email: 'jan@example.com', phone: '0612345678' },
  mainBooker: null,
  customAnswers: [],
};

type Wrapper = Awaited<ReturnType<typeof intlWrapper>>;

describe('registrations table', () => {
  it.each([
    ['nl', 'Aanmeldnummer', 'Ja', 'Nee'],
    ['en', 'Registration number', 'Yes', 'No'],
    ['ar', 'رقم التسجيل', 'نعم', 'لا'],
  ] as const)('shows the %s headings and yes / no', async (locale, heading, yes, no) => {
    render(<HajjRegistrationsTable rows={[ROW]} />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByRole('columnheader', { name: heading })).toBeInTheDocument();
    expect(screen.getByText(yes)).toBeInTheDocument();
    expect(screen.getByText(no)).toBeInTheDocument();
    expect(screen.getByText('HAJ-2027-05-0001')).toBeInTheDocument();
  });
});

describe('registration status', () => {
  it.each([
    ['nl', 'Geen pakket', 'Compleet'],
    ['en', 'No package', 'Complete'],
    ['ar', 'بدون باقة', 'مكتمل'],
  ] as const)('shows the %s status and completeness', async (locale, status, complete) => {
    render(<HajjRegistrationsTable rows={[{ ...ROW, status: 'no_package' }]} />, {
      wrapper: await intlWrapper(locale),
    });

    expect(screen.getByText(status)).toBeInTheDocument();
    expect(screen.getByText(complete)).toBeInTheDocument();
  });
});

describe('empty state, pagination and facts', () => {
  it('words the empty search in Arabic with the typed term unchanged', async () => {
    render(<HajjRegistrationsEmptyState kind="no-results" search="Aisha" />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByText('لم يتم العثور على تسجيلات تطابق “Aisha”.')).toBeInTheDocument();
  });

  it('numbers the page in English', async () => {
    render(
      <HajjListPagination total={120} page={2} pageSize={50} state={{ season: 'x', search: '' }} />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous' })).toBeInTheDocument();
  });

  it('shows the facts in English with the data as it is', async () => {
    render(<HajjRegistrationFacts registration={REGISTRATION} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('heading', { name: 'Main booker' })).toBeInTheDocument();
    expect(screen.getByText('Number of co-travellers')).toBeInTheDocument();
    expect(screen.getByText('HJ-0001')).toBeInTheDocument();
    expect(screen.getByText('jan@example.com').tagName).toBe('BDI');
  });
});

describe('documents block', () => {
  const renderBlock = (wrapper: Wrapper) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <HajjDocumentsBlock
          registrationId="r-1"
          documents={{ photo: 'present', passport: 'addable' }}
        />
      </QueryClientProvider>,
      { wrapper },
    );

  it('shows the document actions in English', async () => {
    renderBlock(await intlWrapper('en'));

    expect(screen.getByRole('heading', { name: 'Documents' })).toBeInTheDocument();
    expect(screen.getByTitle('View Passport photo')).toBeInTheDocument();
    expect(screen.getByTitle('Download passport photo')).toBeInTheDocument();
    expect(screen.getByText('Not provided')).toBeInTheDocument();
  });

  it('shows the document actions in Arabic', async () => {
    renderBlock(await intlWrapper('ar'));

    expect(screen.getByRole('heading', { name: 'المستندات' })).toBeInTheDocument();
    expect(screen.getByText('لم يتم تقديمه')).toBeInTheDocument();
  });
});
