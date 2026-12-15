import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import HajjPhotoTool from '@/components/hajj/photo-tool/HajjPhotoTool';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #683 finding 2026-12-11: after choosing a photo the visitor can pick another one on the
// crop screen, not only after the review.

const mocks = vi.hoisted(() => ({ startOver: vi.fn(), finish: vi.fn() }));

vi.mock('@/components/hajj/photo-tool/PasfotoCropStep', () => ({
  default: () => <div data-testid="pasfoto-crop" />,
}));

vi.mock('@/hooks/hajj-photo/useNusukPhotoFlow', () => ({
  useNusukPhotoFlow: () => ({
    step: 'crop',
    result: null,
    source: { dimensions: { width: 800, height: 1000 } },
    pasfotoCrop: { zoom: 1, offsetX: 0, offsetY: 0 },
    passportRect: { x: 0, y: 0, width: 800, height: 1000 },
    setPasfotoCrop: vi.fn(),
    setPassportRect: vi.fn(),
    error: null,
    isBusy: false,
    choose: vi.fn(),
    rotate: vi.fn(),
    finish: mocks.finish,
    backToCrop: vi.fn(),
    startOver: mocks.startOver,
  }),
}));

describe('HajjPhotoTool crop screen', () => {
  it('offers "Andere foto kiezen" next to "Naar controle"', async () => {
    render(<HajjPhotoTool kind="pasfoto" onReady={vi.fn()} />, {
      wrapper: await intlWrapper('nl'),
    });

    expect(screen.getByTestId('pasfoto-crop')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Naar controle' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Andere foto kiezen' }));

    expect(mocks.startOver).toHaveBeenCalledTimes(1);
    expect(mocks.finish).not.toHaveBeenCalled();
  });
});
