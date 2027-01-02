import { useState } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import StaffRoleField from '@/components/organizer/staff/StaffRoleField';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { StaffRole } from '@/lib/types/staff';

// Card #869: the role is chosen from a list box that explains every role.

function Field() {
  const [role, setRole] = useState<StaffRole | null>(null);
  return <StaffRoleField value={role} onChange={setRole} />;
}

async function renderField() {
  render(<Field />, { wrapper: await intlWrapper('nl') });
  return screen.getByRole('combobox', { name: 'Rol *' });
}

const activeOption = (combobox: HTMLElement) =>
  document.getElementById(combobox.getAttribute('aria-activedescendant') ?? '');

const FEE_HINT = /Je betaalt geen pelgrimkosten/;

describe('role list box', () => {
  it('has nothing selected and is required', async () => {
    const combobox = await renderField();

    expect(combobox).toHaveTextContent('Selecteer een rol');
    expect(combobox).toHaveAttribute('aria-required', 'true');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('explains every role in the list', async () => {
    const combobox = await renderField();
    await userEvent.click(combobox);

    const names = screen
      .getAllByRole('option')
      .map((option) => option.querySelector('[data-role-name]')?.textContent);
    expect(names).toEqual(['Begeleider', 'Reismedewerker', 'Organisator', 'Organisator (app)']);
    expect(
      screen.getByRole('option', { name: /zonder begeleidings- of beheerrechten\./ }),
    ).toHaveAttribute('aria-selected', 'false');
    expect(
      screen.getByRole('option', {
        name: /maar kan alleen in de mobiele app inloggen \(niet via het webplatform\)\./,
      }),
    ).toBeInTheDocument();
  });

  it('is operated with the keyboard', async () => {
    const combobox = await renderField();
    combobox.focus();

    await userEvent.keyboard('{ArrowDown}');
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    expect(activeOption(combobox)).toHaveTextContent('Begeleider');

    await userEvent.keyboard('{End}');
    expect(activeOption(combobox)).toHaveTextContent('Organisator (app)');
    await userEvent.keyboard('{Home}{ArrowDown}{Enter}');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(combobox).toHaveTextContent('Reismedewerker');
    expect(combobox).toHaveFocus();
    expect(screen.getByText(FEE_HINT)).toBeInTheDocument();
  });

  it('reopens on the chosen role and closes with Escape without changing it', async () => {
    const combobox = await renderField();
    combobox.focus();
    await userEvent.keyboard('[Space][ArrowDown][ArrowDown][Space]');
    expect(combobox).toHaveTextContent('Organisator');

    await userEvent.keyboard('{Enter}');
    expect(activeOption(combobox)).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowUp}{Escape}');

    expect(combobox).toHaveAttribute('aria-expanded', 'false');
    expect(combobox).toHaveTextContent('Organisator');
    expect(screen.queryByText(FEE_HINT)).not.toBeInTheDocument();
  });
});
