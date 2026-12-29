import { useState } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';
import SpokenLanguagesSelect from '@/components/forms/SpokenLanguagesSelect';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

function Harness(props: {
  initial?: string[];
  emptyLabel?: string;
  options?: readonly string[];
  hint?: string;
  onChange?: (v: string[]) => void;
}) {
  const [value, setValue] = useState<string[]>(props.initial ?? []);
  return (
    <SpokenLanguagesSelect
      id="talen"
      options={props.options ?? ['en', 'nl', 'ar']}
      value={value}
      emptyLabel={props.emptyLabel}
      hint={props.hint}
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

  it('closes on a click outside, like the other dropdowns (card #735 findings)', async () => {
    await renderSelect();
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('group')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false');
  });

  it('stays open while choosing and closes on Escape', async () => {
    await renderSelect();
    fireEvent.click(screen.getByRole('button'));
    fireEvent.mouseDown(screen.getByLabelText('Nederlands'));
    fireEvent.click(screen.getByLabelText('Nederlands'));
    expect(screen.getByRole('group')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('searches a long list by name and endonym', async () => {
    const options = [...SPOKEN_LANGUAGE_CODES];
    await renderSelect({ options });
    fireEvent.click(screen.getByRole('button'));
    const search = screen.getByRole('searchbox', { name: 'Zoek een taal…' });
    fireEvent.change(search, { target: { value: 'swah' } });
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByLabelText('Swahili (Kiswahili)')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'Türkçe' } });
    expect(screen.getByLabelText('Turks (Türkçe)')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'qqq' } });
    expect(screen.getByText('Geen taal gevonden')).toBeTruthy();
  });

  it('has no search field for a short list', async () => {
    await renderSelect();
    fireEvent.click(screen.getByRole('button'));
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('renders the list outside a clipping card, so every language shows (card #735 finding)', async () => {
    const { container } = render(
      <div className="overflow-hidden" data-testid="card">
        <Harness />
      </div>,
      { wrapper: await intlWrapper('nl') },
    );
    fireEvent.click(screen.getByRole('button'));
    const panel = screen.getByTestId('talen-panel-floating');
    expect(container.contains(panel)).toBe(false);
    expect(panel.parentElement).toBe(document.body);
    expect(panel.className).toContain('fixed');
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('opens upwards when the field sits at the bottom of the screen', async () => {
    const rect = vi
      .spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(100, window.innerHeight - 60, 400, 44));
    await renderSelect();
    fireEvent.click(screen.getByRole('button'));
    const panel = screen.getByTestId('talen-panel-floating');
    expect(panel.dataset.opensUpwards).toBe('true');
    expect(panel.style.bottom).toBe('64px');
    expect(panel.style.left).toBe('100px');
    expect(panel.style.width).toBe('400px');
    rect.mockRestore();
  });

  it('closes when the page is clicked after choosing in the list', async () => {
    await renderSelect();
    fireEvent.click(screen.getByRole('button'));
    fireEvent.mouseDown(screen.getByLabelText('Engels (English)'));
    fireEvent.click(screen.getByLabelText('Engels (English)'));
    expect(screen.getByRole('group')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId('talen-panel-floating')).toBeNull();
  });

  it('shows the hint under the field', async () => {
    await renderSelect({ hint: 'De eerste taal die u kiest, wordt de hoofdtaal.' });
    expect(screen.getByTestId('talen-hint')).toHaveTextContent('De eerste taal die u kiest');
  });
});
