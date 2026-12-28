import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  GUIDE_LIST_TOGGLE_LABEL,
  GuideListExplanation,
  GuideListReadValue,
  GuideListToggle,
} from '@/components/dashboard/GuideListToggle';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderInDutch(ui: React.ReactElement) {
  return render(ui, { wrapper });
}

describe('GuideListToggle', () => {
  it('reports a changed value under the guide-list label', async () => {
    const onChange = vi.fn();
    renderInDutch(<GuideListToggle extraName="Diner" checked={false} onChange={onChange} />);

    await userEvent
      .setup()
      .click(screen.getByRole('checkbox', { name: `${GUIDE_LIST_TOGGLE_LABEL}: Diner` }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('shows an explanation and a read value', () => {
    renderInDutch(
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
