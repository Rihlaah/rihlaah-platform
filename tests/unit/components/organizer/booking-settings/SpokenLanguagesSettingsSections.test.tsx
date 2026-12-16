import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  OrgSpokenLanguagesSection,
  TripSpokenLanguagesSection,
} from '@/components/organizer/booking-settings/SpokenLanguagesSettingsSections';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

/** Card #735: the settings sections read their texts from the catalogs. */

async function renderOrg(
  locale: EnabledLocale,
  { editing, list }: { editing: boolean; list: string[] | null },
) {
  return render(
    <OrgSpokenLanguagesSection
      settings={{ spoken_languages: list }}
      editFormData={{ spoken_languages: list }}
      editingSection={editing ? 'spoken-languages' : null}
      saving={false}
      onEdit={vi.fn()}
      onCancel={vi.fn()}
      onSave={vi.fn()}
      onInputChange={vi.fn()}
    />,
    { wrapper: await intlWrapper(locale) },
  );
}

async function renderTrip(locale: EnabledLocale, override: string[]) {
  return render(
    <TripSpokenLanguagesSection
      tripSettings={{ spoken_languages_override: override }}
      orgSettings={{ spoken_languages: ['nl', 'ar'] }}
      editData={{}}
      setEditData={vi.fn()}
      editingSection={null}
      setEditingSection={vi.fn()}
      saving={false}
      archived={false}
      onSave={vi.fn()}
    />,
    { wrapper: await intlWrapper(locale) },
  );
}

describe('OrgSpokenLanguagesSection', () => {
  it('reads as before in Dutch', async () => {
    await renderOrg('nl', { editing: false, list: null });
    expect(screen.getByText('Gesproken talen')).toBeInTheDocument();
    expect(screen.getByTestId('org-spoken-languages-read')).toHaveTextContent('Alle talen');
    expect(screen.getByText(/Leeg betekent alle talen\./)).toBeInTheDocument();
  });

  it('lists the chosen languages with endonyms in Dutch', async () => {
    await renderOrg('nl', { editing: false, list: ['nl', 'ar'] });
    expect(screen.getByTestId('org-spoken-languages-read')).toHaveTextContent(
      'Nederlands, Arabisch (العربية)',
    );
  });

  it('translates the buttons and the empty label in English', async () => {
    await renderOrg('en', { editing: true, list: [] });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All languages/ })).toBeInTheDocument();
  });

  it('uses the Arabic comma and Arabic names in Arabic', async () => {
    await renderOrg('ar', { editing: false, list: ['nl', 'ar'] });
    expect(screen.getByTestId('org-spoken-languages-read')).toHaveTextContent(
      'الهولندية (Nederlands)، العربية',
    );
  });

  it('opens the same checkbox list in Arabic', async () => {
    await renderOrg('ar', { editing: true, list: [] });
    fireEvent.click(screen.getByRole('button', { name: /جميع اللغات/ }));
    expect(screen.getByRole('group', { name: 'اللغات المحكية' })).toBeInTheDocument();
  });
});

describe('TripSpokenLanguagesSection', () => {
  it('says the list is the organisation list in Dutch', async () => {
    await renderTrip('nl', []);
    expect(screen.getByTestId('trip-spoken-languages-read')).toHaveTextContent(
      'Nederlands, Arabisch (العربية)Lijst van de organisatie',
    );
  });

  it('says the list is customised for this trip in Dutch', async () => {
    await renderTrip('nl', ['en']);
    expect(screen.getByTestId('trip-spoken-languages-read')).toHaveTextContent(
      'Engels (English)Aangepast voor deze reis',
    );
  });

  it('translates the note in English and Arabic', async () => {
    const { unmount } = await renderTrip('en', ['en']);
    expect(screen.getByText('Customised for this trip')).toBeInTheDocument();
    unmount();
    await renderTrip('ar', []);
    expect(screen.getByText('قائمة الشركة')).toBeInTheDocument();
  });
});
