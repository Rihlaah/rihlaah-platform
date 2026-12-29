import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import PassportSection, {
  type PassportFormValues,
} from '@/app/booking/complete-profile/PassportSection';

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

const ALT =
  'Voorbeeld paspoortfoto: goed (recht van boven, alles zichtbaar) en fout (schuin, reflectie, duim in beeld)';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeEach(async () => {
  wrapper = await intlWrapper('nl');
});

function renderSection(values = EMPTY) {
  render(
    <PassportSection pilgrimId="p1" values={values} settings={SETTINGS} onChange={() => {}} />,
    { wrapper },
  );
}

describe('passport copy guidelines', () => {
  it('shows the title, intro and all seven rules', () => {
    renderSection();
    expect(screen.getByText('Zo maak je een goede paspoortfoto')).toBeInTheDocument();
    expect(screen.getByText(/moet automatisch gelezen kunnen worden/)).toBeInTheDocument();
    expect(screen.getByTestId('passport-copy-guidelines').querySelectorAll('li')).toHaveLength(7);
  });

  it('places the block directly above the Kopie paspoort field', () => {
    renderSection();
    const block = screen.getByTestId('passport-copy-guidelines');
    const label = screen.getByText('Kopie paspoort *');
    expect(block.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(block.nextElementSibling).toContainElement(label);
  });

  it('shows the example image lazily with the agreed alt text, between intro and list', () => {
    renderSection();
    const image = screen.getByAltText(ALT);
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image.getAttribute('src')).toContain('paspoortfoto-voorbeeld.webp');
    const block = screen.getByTestId('passport-copy-guidelines');
    const intro = screen.getByText(/moet automatisch gelezen kunnen worden/);
    const list = block.querySelector('ul')!;
    expect(intro.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(image.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('offers tap-to-enlarge for the image', async () => {
    renderSection();
    await userEvent.click(screen.getByRole('button', { name: 'Vergroot voorbeeldafbeelding' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is styled as information, not as an error', () => {
    renderSection();
    const block = screen.getByTestId('passport-copy-guidelines');
    expect(block).not.toHaveAttribute('role', 'alert');
    expect(block.className).not.toMatch(/red/);
  });

  it('stays visible when a copy is already uploaded and keeps the helper text', () => {
    renderSection({ ...EMPTY, passportDocumentUrl: 'https://example.test/x.pdf' });
    expect(screen.getByTestId('passport-copy-guidelines')).toBeInTheDocument();
    expect(screen.getByText('✓ Document geüpload')).toBeInTheDocument();
    expect(screen.getByText(/maximaal 4 MB/)).toBeInTheDocument();
  });
});
