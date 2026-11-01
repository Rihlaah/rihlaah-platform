import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';

import type { UserOrganization } from '@/lib/types';

function organization(id: string, status: UserOrganization['status']): UserOrganization {
  return {
    organization_id: id,
    role: ['organizer'],
    status,
    organization: { id, company_name: `Org ${id}` },
  };
}

// UC-PLAT-004: each option shows its status in Dutch, never the raw value.
describe('OrganizationSelectModal status labels', () => {
  it.each([
    ['active', 'Actief'],
    ['inactive', 'Inactief'],
    ['pending', 'In afwachting'],
  ] as const)('renders %s as "%s"', (status, label) => {
    render(
      <OrganizationSelectModal
        isOpen
        organizations={[organization('a', status)]}
        onSelect={() => {}}
      />,
    );

    expect(screen.getByText(label, { exact: true })).toBeInTheDocument();
    expect(screen.queryByText(status, { exact: true })).not.toBeInTheDocument();
  });
});
