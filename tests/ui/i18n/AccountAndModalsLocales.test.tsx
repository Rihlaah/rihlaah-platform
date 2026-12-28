import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ChangePasswordSection from '@/components/auth/ChangePasswordSection';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import ReauthDialog from '@/components/modals/ReauthDialog';
import RoleSelectModal from '@/components/modals/RoleSelectModal';
import StandardModal from '@/components/modals/StandardModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the own-account sections and the shared modals in English and
// Arabic. The Dutch copy is covered by the tests of each component.

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/lib/services/auth/flows/own-password-client', () => ({
  changePassword: vi.fn(),
  signOutEverywhere: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const CONTEXT = { email: 'a@b.nl', firstName: 'A', lastName: 'B', organizationNames: [] };

describe('ChangePasswordSection', () => {
  it('speaks English', async () => {
    render(<ChangePasswordSection context={CONTEXT} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: 'Change password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveAttribute('dir', 'ltr');
  });

  it('speaks Arabic', async () => {
    render(<ChangePasswordSection context={CONTEXT} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('heading', { name: 'تغيير كلمة المرور' })).toBeInTheDocument();
    expect(screen.getByLabelText('كلمة المرور الحالية')).toBeInTheDocument();
  });
});

describe('shared modals', () => {
  it('labels the close button of StandardModal in Arabic', async () => {
    render(
      <StandardModal isOpen title="T" onClose={vi.fn()}>
        x
      </StandardModal>,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getAllByRole('button', { name: 'إغلاق' }).length).toBeGreaterThan(0);
  });

  it('translates the default buttons of ConfirmationModal', async () => {
    render(
      <ConfirmationModal isOpen title="T" message="M" onConfirm={vi.fn()} onCancel={vi.fn()} />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('asks for the password in Arabic and keeps the field left-to-right', async () => {
    render(
      <ReauthDialog
        isOpen
        isVerifying={false}
        errorMessage={null}
        onSubmit={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByText('تأكيد هويتك')).toBeInTheDocument();
    expect(screen.getByLabelText('كلمة المرور')).toHaveAttribute('dir', 'ltr');
  });

  it('names the roles in English', async () => {
    render(<RoleSelectModal isOpen roles={['guide', 'pilgrim']} onSelect={vi.fn()} />, {
      wrapper: await intlWrapper('en'),
    });

    expect(screen.getByRole('heading', { name: 'Guide' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pilgrim' })).toBeInTheDocument();
  });
});
