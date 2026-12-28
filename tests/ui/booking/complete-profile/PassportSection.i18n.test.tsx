import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { PassportFormValues } from '@/app/booking/complete-profile/PassportSection';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import PassportSection from '@/app/booking/complete-profile/PassportSection';

// Card #703: the passport section (shared by the profile page and the
// passport-update page) in Dutch, English and Arabic.

const SETTINGS = {
  primaryColor: '#000',
  buttonColor: '#000',
  backgroundColor: '#fff',
  headerBackgroundColor: '#000',
  logoUrl: null,
  secondaryColor: '#fff',
};

const EMPTY: PassportFormValues = {
  passportNumber: '',
  passportExpiry: '',
  passportFile: null,
  passportDocumentUrl: null,
  passportUploading: false,
};

// The Dutch text of origin/develop, word for word.
const DUTCH_GUIDELINES = [
  'Fotografeer je opengeslagen paspoort, zodat de pagina met je foto en gegevens helemaal zichtbaar is (alle hoeken). De pagina erboven mag er ook op.',
  'De twee regels met <<< onderaan moeten volledig en scherp te zien zijn.',
  'Leg het paspoort plat en fotografeer recht van boven, niet schuin. Houd de camera dichtbij, zodat het paspoort het beeld zoveel mogelijk vult.',
  'Geen flits en geen lichtvlek of reflectie; gebruik daglicht.',
  'Alle tekst en je pasfoto moeten scherp en leesbaar zijn.',
  'Geen vingers, hoesje of andere voorwerpen over de pagina.',
  'Stuur een originele foto in kleur: geen screenshot of foto die via WhatsApp is doorgestuurd.',
];

async function renderSection(locale: EnabledLocale, values: PassportFormValues = EMPTY) {
  const wrapper = await intlWrapper(locale);
  return render(
    <PassportSection pilgrimId="p1" values={values} settings={SETTINGS} onChange={() => {}} />,
    { wrapper },
  );
}

describe('passport section in Dutch', () => {
  it('shows the guidelines word for word as before', async () => {
    await renderSection('nl');

    const items = screen.getByTestId('passport-copy-guidelines').querySelectorAll('li');
    expect(Array.from(items, (item) => item.textContent)).toEqual(DUTCH_GUIDELINES);
  });

  it('shows the field labels and the upload states as before', async () => {
    const { rerender } = await renderSection('nl');
    expect(screen.getByText('Paspoort')).toBeInTheDocument();
    expect(screen.getByText('Paspoortnummer *')).toBeInTheDocument();
    expect(screen.getByText('Vervaldatum *')).toBeInTheDocument();
    expect(screen.getByText('Bestand kiezen')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('dd-mm-jjjj')).toBeInTheDocument();

    const file = new File(['x'], 'scan.pdf', { type: 'application/pdf' });
    rerender(
      <PassportSection
        pilgrimId="p1"
        values={{ ...EMPTY, passportFile: file, passportUploading: true }}
        settings={SETTINGS}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('Uploaden… scan.pdf')).toBeInTheDocument();
  });
});

describe.each(['en', 'ar'] as const)('passport section in %s', (locale) => {
  it('translates the headings, labels and the helper text', async () => {
    const translate = await translatorFor(locale);
    await renderSection(locale);

    expect(
      screen.getByText(translate('public.completeProfile.passport.heading')),
    ).toBeInTheDocument();
    expect(screen.getByText(translate('pilgrims.new.fields.passportNumber'))).toBeInTheDocument();
    expect(
      screen.getByText(translate('public.completeProfile.passport.expiry')),
    ).toBeInTheDocument();
    expect(screen.getByText(translate('public.completeProfile.passport.copy'))).toBeInTheDocument();
    expect(
      screen.getByText(translate('public.completeProfile.passport.chooseFile')),
    ).toBeInTheDocument();
    expect(screen.getByText(translate('pilgrims.documents.uploadHint'))).toBeInTheDocument();
    expect(
      screen.getByText(translate('public.completeProfile.guidelines.title')),
    ).toBeInTheDocument();
    expect(screen.queryByText('Kopie paspoort *')).not.toBeInTheDocument();
  });

  it('shows all seven guidelines and the translated example description', async () => {
    const translate = await translatorFor(locale);
    await renderSection(locale);

    expect(screen.getByTestId('passport-copy-guidelines').querySelectorAll('li')).toHaveLength(7);
    expect(
      screen.getByAltText(translate('public.completeProfile.guidelines.exampleAlt')),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: translate('public.completeProfile.guidelines.enlarge'),
      }),
    ).toBeInTheDocument();
  });

  it('keeps the passport number, the date and the file name left to right', async () => {
    const file = new File(['x'], 'scan.pdf', { type: 'application/pdf' });
    const { container } = await renderSection(locale, { ...EMPTY, passportFile: file });

    expect(container.querySelectorAll('input[type="text"]')[0]).toHaveAttribute('dir', 'ltr');
    expect(container.querySelector('input[type="date"]')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText(/scan\.pdf/)).toBeInTheDocument();
  });

  it('isolates the machine line mark in the second guideline in Arabic only', async () => {
    await renderSection(locale);

    const items = screen.getByTestId('passport-copy-guidelines').querySelectorAll('li');
    const isolated = locale === 'ar' ? '\u2068<<<\u2069' : '<<<';
    expect(items[1].textContent).toContain(isolated);
  });
});
