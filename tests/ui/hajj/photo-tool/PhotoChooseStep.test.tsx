import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PhotoChooseStep from '@/components/hajj/photo-tool/PhotoChooseStep';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #683 finding 2026-12-11: "Selfie maken" and "Foto maken met camera" only on a phone or
// tablet. On a computer with a mouse (a fine pointer) the camera button is hidden by CSS.

describe('PhotoChooseStep camera button', () => {
  it.each([
    ['pasfoto', 'Selfie maken'],
    ['passport', 'Foto maken met camera'],
  ] as const)('%s: the camera button is hidden for a fine pointer', async (kind, label) => {
    render(<PhotoChooseStep kind={kind} error={null} isBusy={false} onPick={vi.fn()} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(screen.getByRole('button', { name: label })).toHaveClass(
      '[@media(pointer:fine)]:hidden',
    );
    expect(screen.getByRole('button', { name: 'Foto kiezen' })).not.toHaveClass(
      '[@media(pointer:fine)]:hidden',
    );
  });
});
