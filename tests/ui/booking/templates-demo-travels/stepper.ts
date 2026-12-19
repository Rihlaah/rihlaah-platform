import { screen, within } from '@testing-library/react';

// A stepper is a group named after the person, room or extra, with "Minder" and "Meer" buttons.
export function stepperButton(groupName: string, direction: 'Meer' | 'Minder'): HTMLElement {
  return within(screen.getByRole('group', { name: groupName })).getByRole('button', {
    name: direction,
  });
}
