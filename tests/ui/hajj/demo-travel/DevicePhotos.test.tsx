import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DevicePhotos } from '@/components/hajj/demo-travel/DevicePhotos';

// Step 2 of the Demo Travel Hajj page: the photo slots of a fellow traveller speak about that
// person and open the back camera; the visitor's own slots speak to the visitor.

vi.mock('@/hooks/hajj-photo/useCompanionPhotoBlocks', () => ({
  useCompanionPhotoBlocks: () => ({
    numbers: [1],
    canAdd: false,
    add: vi.fn(),
    removeLast: vi.fn(),
    isRemovable: () => false,
  }),
}));

const DEVICE_PHOTOS = {
  photos: {},
  isLoaded: true,
  isPersistent: true,
  save: vi.fn(),
  removePerson: vi.fn(),
  clear: vi.fn(),
};

function blockOf(title: string): HTMLElement {
  render(<DevicePhotos announced={1} maximum={3} devicePhotos={DEVICE_PHOTOS} />);
  return screen.getByRole('heading', { name: title }).closest<HTMLElement>('.h-person')!;
}

describe('Demo Travel: the photos of a fellow traveller', () => {
  it('speak about the traveller and offer no selfie', () => {
    const block = blockOf('Medereiziger 1');

    expect(within(block).getByText(/Kies een foto van deze reiziger\./)).toBeInTheDocument();
    expect(block.textContent).not.toMatch(/jezelf|selfie|je (?:paspoort|gezicht|schouders|foto)/i);
    for (const camera of within(block).getAllByLabelText('Foto maken met camera', {
      selector: 'input',
    })) {
      expect(camera).toHaveAttribute('capture', 'environment');
    }
  });

  it('leave the visitor’s own block as it was', () => {
    const own = blockOf('Je eigen foto’s');

    expect(within(own).getByText(/Kies een foto van jezelf\./)).toBeInTheDocument();
    expect(within(own).getByLabelText('Selfie maken', { selector: 'input' })).toHaveAttribute(
      'capture',
      'user',
    );
  });
});
