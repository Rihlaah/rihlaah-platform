import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PasfotoViewport from '@/components/hajj/photo-tool/PasfotoViewport';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PassportPhotoSource } from '@/lib/passport-photo/load-passport-photo-source';

// Card #683 finding 2026-12-11: no drawing of how the pasfoto should look over the crop; it
// confused people. The frame holds only the photo.

const SOURCE = {
  objectUrl: 'blob:photo',
  dimensions: { width: 800, height: 1000 },
} as unknown as PassportPhotoSource;

describe('PasfotoViewport', () => {
  it('shows the photo without a face drawing on top', async () => {
    render(
      <PasfotoViewport
        source={SOURCE}
        rect={{ x: 0, y: 0, width: 600, height: 800 }}
        onPan={vi.fn()}
        onKeyDown={vi.fn()}
      />,
      { wrapper: await intlWrapper('nl') },
    );

    const frame = screen.getByTestId('pasfoto-crop-frame');
    expect(frame.querySelector('img')).not.toBeNull();
    expect(frame.querySelector('svg')).toBeNull();
  });
});
