import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  GUIDE_LIST_TOGGLE_LABEL,
  GuideListExplanation,
  GuideListReadValue,
  GuideListToggle,
} from '@/components/dashboard/GuideListToggle';

describe('GuideListToggle', () => {
  it('reports a changed value under the guide-list label', async () => {
    const onChange = vi.fn();
    render(<GuideListToggle extraName="Diner" checked={false} onChange={onChange} />);

    await userEvent
      .setup()
      .click(screen.getByRole('checkbox', { name: `${GUIDE_LIST_TOGGLE_LABEL}: Diner` }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('shows an explanation and a read value', () => {
    render(
      <>
        <GuideListExplanation />
        <GuideListReadValue value={true} />
        <GuideListReadValue value={undefined} />
      </>,
    );
    expect(screen.getByText(/ziet de begeleider in de app/)).toBeInTheDocument();
    expect(screen.getByText('Ja')).toBeInTheDocument();
    expect(screen.getByText('Nee')).toBeInTheDocument();
  });
});
