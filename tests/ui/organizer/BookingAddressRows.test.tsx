import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BookingAddressRows from '@/components/organizer/booking-settings/BookingAddressRows';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #756: the booking address of a trip in the dashboard. While Rihlaah hosts the public pages
// it is shown, copied and editable as before; for an organization whose website runs on the site
// API there is no such page, so a notice takes its place and nothing can be copied or opened.

const mocks = vi.hoisted(() => ({
  publicPagesState: vi.fn(),
}));

vi.mock('@/hooks/queries/usePublicPagesState', () => ({
  usePublicPagesState: () => mocks.publicPagesState(),
}));

const ADDRESS = `${window.location.origin}/book/demo-travel/umrah-juni`;
const NOTICE_NL = /De website van deze organisatie is gekoppeld via de API/;

interface RowsProps {
  isEditing?: boolean;
  tripSlug?: string | null;
  tripHasDeparted?: boolean;
  onSlugChange?: (value: string) => void;
}

async function renderRows(props: RowsProps = {}, locale: 'nl' | 'en' | 'ar' = 'nl') {
  return render(
    <BookingAddressRows
      organizationSlug="demo-travel"
      tripSlug={props.tripSlug === undefined ? 'umrah-juni' : props.tripSlug}
      isEditing={props.isEditing ?? false}
      slugValue="umrah-juni"
      onSlugChange={props.onSlugChange ?? vi.fn()}
      tripHasDeparted={props.tripHasDeparted ?? false}
    />,
    { wrapper: await intlWrapper(locale) },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.publicPagesState.mockReturnValue('on');
});

describe('BookingAddressRows while Rihlaah hosts the public pages', () => {
  it('shows the booking address and copies it', async () => {
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    await renderRows();

    expect(screen.getByDisplayValue(ADDRESS)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Kopieer URL' }));

    expect(copy).toHaveBeenCalledWith(ADDRESS);
    expect(screen.queryByText(NOTICE_NL)).toBeNull();
  });

  it('says so when the trip has departed', async () => {
    await renderRows({ tripHasDeparted: true });

    expect(screen.getByText(/niet meer online, omdat de reis al is gestart/)).toBeInTheDocument();
  });

  it('edits the slug behind the booking address', async () => {
    await renderRows({ isEditing: true });

    expect(screen.getByText(`${window.location.origin}/book/demo-travel/`)).toBeInTheDocument();
    expect(screen.getByDisplayValue('umrah-juni')).toBeInTheDocument();
  });

  it('shows no row for a trip without a slug that is not being edited', async () => {
    await renderRows({ tripSlug: null });

    expect(screen.queryByText('Boekings-url')).toBeNull();
  });
});

describe('BookingAddressRows for an organization whose website runs on the site API', () => {
  beforeEach(() => {
    mocks.publicPagesState.mockReturnValue('off');
  });

  it('shows the notice, with no booking address to see, copy or open', async () => {
    await renderRows();

    expect(screen.getByText(NOTICE_NL)).toBeInTheDocument();
    expect(screen.queryByDisplayValue(ADDRESS)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kopieer URL' })).toBeNull();
    expect(screen.queryByText(/book\/demo-travel/)).toBeNull();
  });

  it('shows the notice for a trip that has departed, without the departed note', async () => {
    await renderRows({ tripHasDeparted: true });

    expect(screen.getByText(NOTICE_NL)).toBeInTheDocument();
    expect(screen.queryByText(/niet meer online/)).toBeNull();
  });

  it('keeps the slug editable, without the Rihlaah address in front of it', async () => {
    const user = userEvent.setup();
    const onSlugChange = vi.fn();
    await renderRows({ isEditing: true, onSlugChange });

    expect(screen.getByText(NOTICE_NL)).toBeInTheDocument();
    expect(screen.queryByText(/book\/demo-travel/)).toBeNull();
    await user.type(screen.getByLabelText('Korte naam van de reis'), 'X');

    expect(onSlugChange).toHaveBeenCalledWith('umrah-junix');
  });

  it.each([
    ['en', /This organization's website is connected through the API/],
    ['ar', /موقع هذه الشركة مرتبط عبر واجهة API/],
  ] as const)('shows the %s notice', async (locale, notice) => {
    await renderRows({}, locale);

    expect(screen.getByText(notice)).toBeInTheDocument();
  });
});

describe('BookingAddressRows before the server has answered', () => {
  it('shows neither the address nor the notice', async () => {
    mocks.publicPagesState.mockReturnValue('loading');

    await renderRows();

    expect(screen.queryByDisplayValue(ADDRESS)).toBeNull();
    expect(screen.queryByText(NOTICE_NL)).toBeNull();
  });
});
