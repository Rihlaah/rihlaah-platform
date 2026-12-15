import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import CreateGroupModal from '@/components/organizer/CreateGroupModal';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const GUIDES = [
  { id: 'g-1', first_name: 'Amina', last_name: 'Bakker' },
  { id: 'g-2', first_name: 'Yusuf', last_name: 'Demir' },
];

function renderModal(onCreate = vi.fn()) {
  render(
    <CreateGroupModal
      isOpen
      groupName="Groep 3"
      guides={GUIDES}
      creating={false}
      onClose={vi.fn()}
      onCreate={onCreate}
    />,
    { wrapper },
  );
  return onCreate;
}

describe('CreateGroupModal', () => {
  it('creates the group with every selected guide', () => {
    const onCreate = renderModal();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Amina Bakker' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Yusuf Demir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanmaken' }));

    expect(onCreate).toHaveBeenCalledWith(['g-1', 'g-2']);
  });

  it('creates a group without guides when none is selected', () => {
    const onCreate = renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Aanmaken' }));

    expect(onCreate).toHaveBeenCalledWith([]);
  });

  it('opens without guides selected after the parent closed it', () => {
    const props = {
      groupName: 'Groep 2',
      guides: GUIDES,
      creating: false,
      onClose: vi.fn(),
      onCreate: vi.fn(),
    };
    const { rerender } = render(<CreateGroupModal isOpen {...props} />, { wrapper });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Amina Bakker' }));

    rerender(<CreateGroupModal isOpen={false} {...props} />);
    rerender(<CreateGroupModal isOpen {...props} />);

    expect(screen.getByRole('checkbox', { name: 'Amina Bakker' })).not.toBeChecked();
  });
});
