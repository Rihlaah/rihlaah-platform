import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import LoadErrorPanel from '@/components/dashboard/LoadErrorPanel';

describe('LoadErrorPanel', () => {
  it('shows the message as an alert with a retry button', () => {
    const onRetry = vi.fn();
    render(<LoadErrorPanel message="Er is een fout opgetreden bij het laden" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Er is een fout opgetreden bij het laden');
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
