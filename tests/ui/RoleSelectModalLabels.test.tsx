import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import RoleSelectModal from '@/components/modals/RoleSelectModal';

import { intlWrapper } from '../stubs/intl-wrapper';

// Card #817: the role is never offered, but a raw role id must never show.
describe('RoleSelectModal', () => {
  it.each([
    ['nl', 'Mobiele organisator'],
    ['en', 'Mobile organizer'],
    ['ar', 'المنظِّم عبر التطبيق'],
  ] as const)('names the app organizer role in %s', async (locale, label) => {
    const wrapper = await intlWrapper(locale);

    render(<RoleSelectModal isOpen roles={['app_organizer']} onSelect={() => {}} />, { wrapper });

    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
