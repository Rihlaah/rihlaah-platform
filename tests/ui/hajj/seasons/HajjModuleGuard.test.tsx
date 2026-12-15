import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjModuleGuard from '@/components/hajj/seasons/HajjModuleGuard';

import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

// Card #683: one guard for the whole Hajj section. Loading shows no page and no tabs, the module off
// is a not-found for every Hajj URL, the module on shows the tabs and the page.

const mocks = vi.hoisted(() => ({
  state: { value: 'loading' as 'loading' | 'on' | 'off' },
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/organisator/hadj',
  notFound: mocks.notFound,
}));
vi.mock('@/hooks/useHajjModuleEnabled', () => ({ useHajjModuleState: () => mocks.state.value }));

beforeEach(() => {
  mocks.notFound.mockClear();
});

describe('HajjModuleGuard', () => {
  it('shows a loading state and neither tabs nor page while the flag is loading', () => {
    mocks.state.value = 'loading';
    render(<HajjModuleGuard>pagina</HajjModuleGuard>);

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText('pagina')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Seizoenen' })).not.toBeInTheDocument();
  });

  it('is a not-found with the module off', () => {
    mocks.state.value = 'off';

    expect(() => render(<HajjModuleGuard>pagina</HajjModuleGuard>)).toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalled();
  });

  it('shows the tabs and the page with the module on', () => {
    mocks.state.value = 'on';
    render(<HajjModuleGuard>pagina</HajjModuleGuard>);

    expect(screen.getByRole('link', { name: 'Seizoenen' })).toBeInTheDocument();
    expect(screen.getByText('pagina')).toBeInTheDocument();
  });
});
