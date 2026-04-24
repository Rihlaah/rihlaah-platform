import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import InputField from '@/components/forms/InputField';

// Phase 4 TODO: Add axe-core accessibility tests once
// @axe-core/react is added to devDependencies.

describe('InputField', () => {
  it('renders with a placeholder', () => {
    render(<InputField value="" onChange={vi.fn()} placeholder="Enter name" />);
    expect(screen.getByPlaceholderText('Enter name')).toBeInTheDocument();
  });

  it('calls onChange with the typed character', async () => {
    const spy = vi.fn();
    render(<InputField value="" onChange={spy} />);
    await userEvent.type(screen.getByRole('textbox'), 'a');
    expect(spy).toHaveBeenCalledWith('a');
  });

  it('is disabled when the disabled prop is true', () => {
    render(<InputField value="" onChange={vi.fn()} disabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('renders as type=email when specified', () => {
    render(<InputField value="" onChange={vi.fn()} type="email" />);
    expect(screen.getByRole('textbox')).toHaveAttribute('type', 'email');
  });
});
