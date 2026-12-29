import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../../../stubs/intl-render';

import HajjSectionLayout from '@/app/dashboard/organisator/hadj/layout';

const { render } = intlRenderers();

// Card #683: the Hajj layout renders the organiser header (Hadj highlighted), then the tabs,
// then the page.

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/organisator/hadj' }));
vi.mock('@/components/layout/OrganizerHeader', () => ({
  default: ({ currentPage }: { currentPage: string }) => (
    <header data-testid="organizer-header">{currentPage}</header>
  ),
}));

vi.mock('@/hooks/useHajjModuleEnabled', () => ({ useHajjModuleState: () => 'on' }));

describe('HajjSectionLayout', () => {
  it('renders the header with Hadj current, then the tabs, then the page', () => {
    const { container } = render(
      <HajjSectionLayout>
        <main>pagina</main>
      </HajjSectionLayout>,
    );

    expect(screen.getByTestId('organizer-header').textContent).toBe('hadj');
    const order = Array.from(container.querySelectorAll('header, nav, main')).map(
      (element) => element.tagName,
    );
    expect(order).toEqual(['HEADER', 'NAV', 'MAIN']);
  });
});
