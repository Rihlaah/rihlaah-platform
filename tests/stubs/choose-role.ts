import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Picks an option of the role list box on "Nieuwe medewerker"; `role` is its visible name. */
export async function chooseRole(role: string): Promise<void> {
  await userEvent.click(screen.getByRole('combobox', { name: /^Rol/ }));
  const option = screen
    .getAllByRole('option')
    .find((candidate) => candidate.querySelector('[data-role-name]')?.textContent === role);
  if (!option) {
    throw new Error(`no role option "${role}"`);
  }
  await userEvent.click(option);
}
