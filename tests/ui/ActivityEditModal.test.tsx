import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import ActivityEditModal from '@/components/modals/ActivityEditModal';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const ORIGINAL_TZ = process.env.TZ;

const MEDINA_STAY = {
  city: 'Medina',
  check_in_date: '2026-12-12',
  check_out_date: '2026-12-16',
  time_zone: 'Asia/Riyadh',
};

const STORED_ACTIVITY = {
  id: 'activity-1',
  trip_id: 'trip-1',
  date: '2026-12-14',
  time: '14:15:00',
  name: 'Ontbijt',
  description: 'Samen eten',
  is_manual: true,
  deadline_time: '13:00:00',
  time_zone: 'Asia/Riyadh' as string | null,
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ groups: [] }) })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

function renderCreate(overrides: { stays?: (typeof MEDINA_STAY)[] } = {}) {
  const onCreate = vi.fn();
  render(
    <ActivityEditModal
      isOpen
      onClose={vi.fn()}
      activity={null}
      onSave={vi.fn()}
      onDelete={vi.fn()}
      onCreate={onCreate}
      isCreateMode
      selectedDate="2026-12-14"
      stays={overrides.stays ?? []}
    />,
    { wrapper },
  );
  return { onCreate };
}

function renderEdit(activity: typeof STORED_ACTIVITY, stays: (typeof MEDINA_STAY)[] = []) {
  const onSave = vi.fn();
  render(
    <ActivityEditModal
      isOpen
      onClose={vi.fn()}
      activity={activity}
      onSave={onSave}
      onDelete={vi.fn()}
      stays={stays}
    />,
    { wrapper },
  );
  return { onSave };
}

function zoneSelect(): HTMLSelectElement {
  return screen.getByLabelText('Tijdzone', { selector: 'select' });
}

async function fillRequiredFields() {
  await userEvent.type(screen.getByTitle('Titel'), 'Excursie');
  await userEvent.type(screen.getByTitle('Starttijd'), '09:30');
}

describe('ActivityEditModal time zone', () => {
  it('a new activity defaults to the device zone and stores it', async () => {
    process.env.TZ = 'Asia/Riyadh';
    const { onCreate } = renderCreate();
    expect(zoneSelect()).toHaveValue('Asia/Riyadh');

    await fillRequiredFields();
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ time_zone: 'Asia/Riyadh' }));
  });

  it('stores a zone outside the Netherlands and Saudi Arabia', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { onCreate } = renderCreate();

    await userEvent.selectOptions(zoneSelect(), 'Asia/Jakarta');
    await fillRequiredFields();
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ time_zone: 'Asia/Jakarta' }));
  });

  it('falls back to Europe/Amsterdam when the device reports a zone the server refuses', async () => {
    process.env.TZ = 'Etc/GMT+3';
    const { onCreate } = renderCreate();
    expect(zoneSelect()).toHaveValue('Europe/Amsterdam');

    await fillRequiredFields();
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({ time_zone: 'Europe/Amsterdam' }),
    );
  });

  it('offers the stay zone as a hint and switches with one tap', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { onCreate } = renderCreate({ stays: [MEDINA_STAY] });
    expect(screen.getByText('Op 14 dec verblijft de groep in Medina (GMT+3).')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Gebruik GMT+3' }));
    expect(zoneSelect()).toHaveValue('Asia/Riyadh');

    await fillRequiredFields();
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ time_zone: 'Asia/Riyadh' }));
  });

  it('editing keeps the stored zone and shows the deadline in that zone', async () => {
    process.env.TZ = 'Europe/Amsterdam';
    const { onSave } = renderEdit(STORED_ACTIVITY);
    expect(zoneSelect()).toHaveValue('Asia/Riyadh');
    expect(screen.getByText('Dezelfde tijdzone als de starttijd (GMT+3).')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ time_zone: 'Asia/Riyadh' }));
  });

  it('shows the deadline zone note next to the deadline field', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderEdit(STORED_ACTIVITY);

    const deadlineRow = screen.getByTestId('activity-deadline-row');

    expect(within(deadlineRow).getByTitle('Deadline')).toBeInTheDocument();
    expect(within(deadlineRow).getByTestId('activity-deadline-zone-note')).toHaveTextContent(
      'Dezelfde tijdzone als de starttijd (GMT+3).',
    );
  });

  it('an old activity without a zone is pre-selected on the stay zone', () => {
    process.env.TZ = 'Europe/Amsterdam';
    renderEdit({ ...STORED_ACTIVITY, time_zone: null }, [MEDINA_STAY]);
    expect(zoneSelect()).toHaveValue('Asia/Riyadh');
  });

  it('an old activity without a zone and without a stay uses the device zone', () => {
    process.env.TZ = 'Europe/London';
    renderEdit({ ...STORED_ACTIVITY, time_zone: null });
    expect(zoneSelect()).toHaveValue('Europe/London');
  });
});

describe('ActivityEditModal schedule visibility (card #682)', () => {
  it('does not show a "Toon in reisschema" checkbox', () => {
    renderCreate();
    expect(screen.queryByText('Toon in reisschema')).not.toBeInTheDocument();
  });

  it('a new activity is always in the trip schedule', async () => {
    const { onCreate } = renderCreate();
    await fillRequiredFields();
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ show_in_schedule: true }));
  });

  it('saving an old hidden activity puts it back in the trip schedule', async () => {
    const { onSave } = renderEdit({ ...STORED_ACTIVITY, show_in_schedule: false } as never);
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ show_in_schedule: true }));
  });
});
