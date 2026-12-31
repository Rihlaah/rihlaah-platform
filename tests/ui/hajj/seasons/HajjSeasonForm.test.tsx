import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import HajjSeasonForm from '@/components/hajj/seasons/HajjSeasonForm';

import { intlRenderers } from '../../../stubs/intl-render';

import type { HajjSeasonFormValues } from '@/lib/services/hajj-seasons/hajj-season-types';

const { render } = intlRenderers();

// Card #683: the one season form, for create and edit: exactly the fields of the brief, the
// public name with its month, Dutch errors next to the fields.

const FILLED: HajjSeasonFormValues = {
  ...EMPTY_SEASON_FORM_VALUES,
  label: 'Hadj 2027',
  hijriYear: '1448',
  expectedStartDate: '2027-05-01',
  expectedEndDate: '2027-05-25',
};

function renderForm(overrides: Partial<React.ComponentProps<typeof HajjSeasonForm>> = {}) {
  const onSubmit = vi.fn();
  render(
    <HajjSeasonForm
      initialValues={FILLED}
      submitLabel="Opslaan"
      isSaving={false}
      serverErrors={{}}
      formError={null}
      onSubmit={onSubmit}
      {...overrides}
    />,
  );
  return onSubmit;
}

describe('HajjSeasonForm', () => {
  it('shows exactly the fields of the brief and no slug, status or age field', () => {
    renderForm();

    for (const label of [
      'Naam',
      'Hijri-jaar',
      'Verwachte begindatum',
      'Verwachte einddatum',
      'Aanmelding opent op',
      'Aanmelding sluit op',
      'WhatsApp-nummer',
      'WhatsApp-communitylink',
      'Privacy-URL',
      'Paspoortkopie',
      'Pasfoto',
      'Maximaal aantal personen per aanmelding',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('Namen van de Saoedische partner(s)')).toBeInTheDocument();
    expect(screen.queryByLabelText(/slug|status|leeftijd/i)).toBeNull();
  });

  // Card #861: a photo can no longer be required.
  it('offers only optional or not asked for the two documents, optional by default', () => {
    renderForm();

    for (const label of ['Paspoortkopie', 'Pasfoto']) {
      const select = screen.getByLabelText<HTMLSelectElement>(label);
      expect([...select.options].map((option) => option.textContent)).toEqual([
        'Optioneel',
        'Niet vragen',
      ]);
      expect(select.value).toBe('optional');
    }
  });

  it('shows the name as the public page will show it, with the month', () => {
    renderForm();

    expect(screen.getByText('Hadj mei 2027')).toBeInTheDocument();
  });

  it('explains that an empty window end means no limit', () => {
    renderForm();

    expect(screen.getByText(/Leeg betekent geen limiet/)).toBeInTheDocument();
  });

  it('words the maximum persons as main booker plus co-travellers', () => {
    renderForm();

    expect(screen.getByText(/hoofdboeker telt mee/i)).toBeInTheDocument();
  });

  it('stops a wrong form and shows the Dutch message next to the field', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm({ initialValues: { ...FILLED, label: '', hijriYear: '1200' } });

    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Vul de naam van het seizoen in.')).toBeInTheDocument();
    expect(screen.getByText('Vul een Hijri-jaar tussen 1440 en 1600 in.')).toBeInTheDocument();
    expect(screen.getByLabelText('Naam')).toHaveAttribute('aria-invalid', 'true');
  });

  it('submits the values as typed when the form is right', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    fireEvent.change(screen.getByLabelText('Aanmelding opent op'), {
      target: { value: '2027-04-10T18:00' },
    });
    await user.type(screen.getByLabelText('WhatsApp-nummer'), '+31612345678');
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onSubmit).toHaveBeenCalledWith({
      ...FILLED,
      registrationOpensAt: '2027-04-10T18:00',
      whatsappNumber: '+31612345678',
    });
  });

  it('shows the messages the server sent next to their fields', () => {
    renderForm({
      serverErrors: { hijriYear: ['Deze organisatie heeft al een seizoen voor dit Hijri-jaar.'] },
      formError: 'Controleer de gemarkeerde velden.',
    });

    expect(
      screen.getByText('Deze organisatie heeft al een seizoen voor dit Hijri-jaar.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Controleer de gemarkeerde velden.');
  });

  it('adds and removes partner names', async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.click(screen.getByRole('button', { name: 'Partner toevoegen' }));
    await user.type(screen.getByLabelText('Partner 1'), 'Al Safwa');
    await user.click(screen.getByRole('button', { name: 'Partner toevoegen' }));
    await user.click(screen.getByRole('button', { name: 'Verwijder partner 2' }));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onSubmit).toHaveBeenCalledWith({ ...FILLED, saudiPartnerNames: ['Al Safwa'] });
  });

  it('disables saving while a save is running', () => {
    renderForm({ isSaving: true });

    expect(screen.getByRole('button', { name: 'Bezig…' })).toBeDisabled();
  });
});
