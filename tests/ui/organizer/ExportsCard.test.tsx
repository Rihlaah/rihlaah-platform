import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import ExportsCard from '@/components/organizer/exports/ExportsCard';

import type { ExportRowConfig } from '@/lib/exports/export-rows';

function row(overrides: Partial<ExportRowConfig>): ExportRowConfig {
  return {
    id: 'demo',
    title: 'Demo export',
    description: 'Een demo.',
    buttonLabel: 'Demo exporteren',
    disabledReason: null,
    renderModal: ({ isOpen }) => (isOpen ? <div>demo modal</div> : null),
    ...overrides,
  };
}

describe('ExportsCard', () => {
  it('renders one row per export with title, description and button', () => {
    render(<ExportsCard rows={[row({}), row({ id: 'second', title: 'Tweede' })]} />);
    expect(screen.getByRole('heading', { name: 'Exports' })).toBeInTheDocument();
    expect(screen.getByText('Demo export')).toBeInTheDocument();
    expect(screen.getByText('Tweede')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Demo exporteren' })).toHaveLength(2);
  });

  it('disables the button and shows the reason when the row is unavailable', () => {
    render(<ExportsCard rows={[row({ disabledReason: 'Nog geen pelgrims op deze reis.' })]} />);
    expect(screen.getByRole('button', { name: 'Demo exporteren' })).toBeDisabled();
    expect(screen.getByText('Nog geen pelgrims op deze reis.')).toBeInTheDocument();
  });

  it('opens the modal of the clicked row', async () => {
    render(<ExportsCard rows={[row({})]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Demo exporteren' }));
    expect(screen.getByText('demo modal')).toBeInTheDocument();
  });
});
