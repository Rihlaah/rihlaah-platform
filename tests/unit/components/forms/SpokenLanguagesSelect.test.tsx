import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SpokenLanguagesSelect from '@/components/forms/SpokenLanguagesSelect';

function Harness(props: {
  initial?: string[];
  emptyLabel?: string;
  onChange?: (v: string[]) => void;
}) {
  const [value, setValue] = useState<string[]>(props.initial ?? []);
  return (
    <SpokenLanguagesSelect
      id="talen"
      options={['en', 'nl', 'ar']}
      value={value}
      emptyLabel={props.emptyLabel}
      onChange={(next) => {
        setValue(next);
        props.onChange?.(next);
      }}
    />
  );
}

describe('SpokenLanguagesSelect', () => {
  it('shows the empty label while nothing is chosen', () => {
    render(<Harness emptyLabel="Alle talen" />);
    expect(screen.getByRole('button', { name: /Alle talen/ })).toBeTruthy();
  });

  it('opens a checkbox group and keeps the click order (first = main)', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByLabelText('Arabisch (العربية)'));
    fireEvent.click(screen.getByLabelText('Engels (English)'));
    expect(onChange).toHaveBeenLastCalledWith(['ar', 'en']);
    expect(screen.getByText(/Hoofdtaal: Arabisch/)).toBeTruthy();
  });

  it('removes a language again', () => {
    render(<Harness initial={['nl', 'en']} />);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByLabelText('Nederlands'));
    expect(screen.getByText(/Hoofdtaal: Engels/)).toBeTruthy();
  });

  it('exposes expanded state for assistive technology', () => {
    render(<Harness />);
    const trigger = screen.getByRole('button');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });
});
