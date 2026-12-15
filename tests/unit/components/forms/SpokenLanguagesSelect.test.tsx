import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SpokenLanguagesSelect from '@/components/forms/SpokenLanguagesSelect';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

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

async function renderSelect(
  props: Parameters<typeof Harness>[0] = {},
  locale: EnabledLocale = 'nl',
) {
  return render(<Harness {...props} />, { wrapper: await intlWrapper(locale) });
}

describe('SpokenLanguagesSelect', () => {
  it('shows the empty label while nothing is chosen', async () => {
    await renderSelect({ emptyLabel: 'Alle talen' });
    expect(screen.getByRole('button', { name: /Alle talen/ })).toBeTruthy();
  });

  it('opens a checkbox group and keeps the click order (first = main)', async () => {
    const onChange = vi.fn();
    await renderSelect({ onChange });
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByLabelText('Arabisch (العربية)'));
    fireEvent.click(screen.getByLabelText('Engels (English)'));
    expect(onChange).toHaveBeenLastCalledWith(['ar', 'en']);
    expect(screen.getByTestId('talen-main')).toHaveTextContent('Hoofdtaal: Arabisch');
  });

  it('removes a language again', async () => {
    await renderSelect({ initial: ['nl', 'en'] });
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByLabelText('Nederlands'));
    expect(screen.getByTestId('talen-main')).toHaveTextContent('Hoofdtaal: Engels');
  });

  it('exposes expanded state for assistive technology', async () => {
    await renderSelect();
    const trigger = screen.getByRole('button');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });

  it('uses the default empty label and counts the chosen languages', async () => {
    await renderSelect({ initial: ['nl', 'en', 'ar'] });
    expect(screen.getByRole('button')).toHaveTextContent('3 talen gekozen');
  });

  it('names the languages and the main language in English', async () => {
    await renderSelect({ initial: ['ar', 'nl'] }, 'en');
    expect(screen.getByRole('button')).toHaveTextContent('2 languages selected');
    expect(screen.getByTestId('talen-main')).toHaveTextContent('Main language: Arabic');
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByLabelText('Dutch (Nederlands)')).toBeTruthy();
    expect(screen.getByLabelText('English')).toBeTruthy();
  });

  it('uses the Arabic plural forms and names, without an endonym that repeats the name', async () => {
    await renderSelect({ initial: ['ar', 'nl'] }, 'ar');
    expect(screen.getByRole('button')).toHaveTextContent('تم اختيار لغتين');
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByLabelText('العربية')).toBeTruthy();
    expect(screen.getByLabelText('الهولندية (Nederlands)')).toBeTruthy();
  });
});
