import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import LoadErrorPanel from '@/components/dashboard/LoadErrorPanel';

import { intlWrapper } from '../../stubs/intl-wrapper';

describe('LoadErrorPanel', () => {
  it('shows the message as an alert with a retry button', async () => {
    const onRetry = vi.fn();
    render(<LoadErrorPanel message="Er is een fout opgetreden bij het laden" onRetry={onRetry} />, {
      wrapper: await intlWrapper(),
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Er is een fout opgetreden bij het laden');
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
