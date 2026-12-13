import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import HajjSeasonPublishPanel from '@/components/hajj/seasons/HajjSeasonPublishPanel';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683: publish and withdraw, each behind a confirmation that says what happens. There is no
// archive and no delete button.

function renderPanel(status: 'draft' | 'published' | 'archived', onChange = vi.fn()) {
  render(
    <HajjSeasonPublishPanel
      status={status}
      isBusy={false}
      errorMessage={null}
      onChange={onChange}
    />,
    { wrapper },
  );
  return onChange;
}

describe('HajjSeasonPublishPanel', () => {
  it('offers only Publiceren for a draft and asks what will happen', async () => {
    const user = userEvent.setup();
    const onChange = renderPanel('draft');

    expect(screen.queryByRole('button', { name: 'Publicatie intrekken' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Publiceren' }));

    expect(screen.getByText(/De pagina wordt zichtbaar voor iedereen/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Ja, publiceren' }));
    expect(onChange).toHaveBeenCalledWith('publish');
  });

  it('offers only Publicatie intrekken for a published season', async () => {
    const user = userEvent.setup();
    const onChange = renderPanel('published');

    expect(screen.queryByRole('button', { name: 'Publiceren' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Publicatie intrekken' }));

    expect(
      screen.getByText(/De pagina verdwijnt voor bezoekers. Bestaande aanmeldingen blijven staan./),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ja, intrekken' }));
    expect(onChange).toHaveBeenCalledWith('unpublish');
  });

  it('changes nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup();
    const onChange = renderPanel('draft');

    await user.click(screen.getByRole('button', { name: 'Publiceren' }));
    await user.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByText(/zichtbaar voor iedereen/)).toBeNull();
  });

  it('shows the status and has no button for an archived season', () => {
    renderPanel('archived');

    expect(screen.getByText('Gearchiveerd')).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('shows why a change failed', () => {
    render(
      <HajjSeasonPublishPanel
        status="draft"
        isBusy={false}
        errorMessage="U heeft geen rechten om seizoenen te wijzigen."
        onChange={vi.fn()}
      />,
      { wrapper },
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'U heeft geen rechten om seizoenen te wijzigen.',
    );
  });
});
