import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CelebrityHolidaysHadjDeparture, {
  type TemplateFlightItem,
} from '@/components/booking/templates/CelebrityHolidaysHadjDeparture';
import CelebrityHolidaysHadjHero from '@/components/booking/templates/CelebrityHolidaysHadjHero';
import { PhotosPanel } from '@/components/booking/templates/CelebrityHolidaysHadjPanels';
import { CHH_GALLERY } from '@/components/booking/templates/CelebrityHolidaysHadjTheme';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

// Card #757: the Celebrity template shows the data of the trip; a trip without it renders what
// it always did.

// The big photo and the thumbnail of each of the six fixed photos.
const BIG_PHOTO_AND_THUMBNAILS = 7;

function imageSources(container: HTMLElement): string[] {
  return [...container.querySelectorAll('img')].map((image) => image.getAttribute('src') ?? '');
}

function renderHero(props: {
  modalConfig?: Record<string, string>;
  texts?: { label: string; value: string }[];
}) {
  return render(
    <CelebrityHolidaysHadjHero
      tripName="Umrah december"
      formattedPrice="1.299"
      modalConfig={props.modalConfig ?? {}}
      texts={props.texts}
      headerImageUrl={null}
      isSoldOut={false}
    />,
  );
}

describe('the hero without the new data', () => {
  it('shows the fixed gallery, the legacy check lines and the fixed texts', () => {
    const { container } = renderHero({
      modalConfig: {
        promotion_label: 'Deal!',
        text_field_1: 'Vlucht inbegrepen',
        text_field_2: 'Visum',
      },
    });

    expect(imageSources(container).filter((source) => source.includes('gallery-'))).toHaveLength(
      BIG_PHOTO_AND_THUMBNAILS,
    );
    expect(screen.getByText('Vlucht inbegrepen')).toBeInTheDocument();
    expect(screen.getByText('Visum')).toBeInTheDocument();
    expect(screen.getByText('Volledig verzorgde umrah')).toBeInTheDocument();
    expect(screen.getByText('900+ klanten - 4,9/5')).toBeInTheDocument();
    expect(screen.getByText('Deal!')).toBeInTheDocument();
  });
});

describe('the hero with the trip data', () => {
  it('shows the cover photos of the trip, the first as the big photo', () => {
    const { container } = renderHero({
      modalConfig: {
        header_image_urls: ['https://cdn.test/cover-1.jpg', 'https://cdn.test/cover-2.jpg'],
      } as never,
    });

    const sources = imageSources(container).map((source) => decodeURIComponent(source));
    expect(sources[0]).toContain('cover-1.jpg');
    expect(sources.filter((source) => source.includes('cover-'))).toHaveLength(3);
    expect(sources.some((source) => source.includes('gallery-'))).toBe(false);
  });

  it('adds the video of the trip as the last entry of the gallery', () => {
    renderHero({
      modalConfig: {
        header_image_urls: ['https://cdn.test/cover-1.jpg'],
        video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      } as never,
    });

    expect(screen.getByRole('button', { name: 'Video' })).toBeInTheDocument();
  });

  it('shows no video entry for a stored link that does not parse', () => {
    renderHero({ modalConfig: { video_url: 'javascript:alert(1)' } as never });

    expect(screen.queryByRole('button', { name: 'Video' })).toBeNull();
  });

  it('picks the check lines, the subtitle and the rating by label', () => {
    renderHero({
      modalConfig: { text_field_1: 'legacy line' },
      texts: [
        { label: 'Periode', value: 'December (11 Dagen)' },
        { label: 'Hotel Mekka', value: 'Address Jabal Omar' },
        { label: 'Promotie ondertitel', value: 'Alles inbegrepen' },
        { label: 'Beoordeling', value: '900+ klanten - 4,9/5' },
      ],
    });

    expect(screen.getByText('December (11 Dagen)')).toBeInTheDocument();
    expect(screen.getByText('Address Jabal Omar')).toBeInTheDocument();
    expect(screen.queryByText('legacy line')).toBeNull();
    expect(screen.getByText('Alles inbegrepen')).toBeInTheDocument();
    expect(screen.queryByText('Volledig verzorgde umrah')).toBeNull();
    expect(screen.getByText('900+ klanten - 4,9/5')).toBeInTheDocument();
  });

  it('keeps the legacy lines when only other labels exist', () => {
    renderHero({
      modalConfig: { text_field_1: 'legacy line' },
      texts: [{ label: 'Maand', value: 'December' }],
    });

    expect(screen.getByText('legacy line')).toBeInTheDocument();
    expect(screen.getByText('900+ klanten - 4,9/5')).toBeInTheDocument();
  });
});

describe('the photos tab', () => {
  it('shows the fixed photos without gallery photos of the trip', () => {
    const { container } = render(<PhotosPanel />);
    expect(imageSources(container)).toHaveLength(CHH_GALLERY.length);
  });

  it('shows the gallery photos of the trip when it has them', () => {
    const { container } = render(
      <PhotosPanel imageUrls={['https://x.test/a.jpg', 'https://x.test/b.jpg']} />,
    );
    expect(decodeURIComponent(imageSources(container).join(' '))).toContain('a.jpg');
    expect(imageSources(container)).toHaveLength(2);
  });
});

const OUTBOUND: TemplateFlightItem = {
  flight_type: 'heen',
  leg_order: 1,
  departure_date: '2026-12-05',
  departure_time: '10:25:00',
  departure_time_zone: 'Europe/Amsterdam',
  arrival_time: '18:40:00',
  arrival_time_zone: 'Asia/Riyadh',
  departure_airport: 'Amsterdam - Schiphol',
  arrival_airport: 'Jeddah - King Abdulaziz',
};

const RETURN: TemplateFlightItem = {
  ...OUTBOUND,
  flight_type: 'terug',
  departure_date: '2026-12-19',
  departure_airport: 'Jeddah - King Abdulaziz',
  arrival_airport: 'Amsterdam - Schiphol',
  departure_time_zone: 'Asia/Riyadh',
  arrival_time_zone: 'Europe/Amsterdam',
};

async function renderDeparture(
  flights: TemplateFlightItem[],
  texts?: { label: string; value: string }[],
) {
  return render(
    <CelebrityHolidaysHadjDeparture
      tripName="Umrah"
      startDate="2026-12-05"
      endDate="2026-12-19"
      durationDays={15}
      flights={flights}
      texts={texts}
    />,
    { wrapper: await intlWrapper('nl') },
  );
}

describe('the flight strip', () => {
  it('keeps the Saudia logo and the computed duration for a trip without the new data', async () => {
    await renderDeparture([OUTBOUND, RETURN]);

    expect(screen.getAllByAltText('Saudi Arabian Airlines')).toHaveLength(2);
    expect(screen.getAllByText(/\(Nonstop\)/)).toHaveLength(2);
  });

  it('shows the logo of the airline of the leg, by IATA code', async () => {
    await renderDeparture([
      { ...OUTBOUND, airline_ref: { iata_code: 'RJ' } },
      { ...RETURN, airline_ref: { iata_code: 'SV' } },
    ]);

    expect(screen.getAllByAltText('Royal Jordanian')).toHaveLength(1);
    expect(screen.getAllByAltText('Saudi Arabian Airlines')).toHaveLength(1);
  });

  it('shows the uploaded logo of the airline whole in its box', async () => {
    const image_url = 'https://cdn.test/airlines/tk.png';
    await renderDeparture([
      { ...OUTBOUND, airline: 'Turkish Airlines', airline_ref: { iata_code: 'TK', image_url } },
    ]);

    const logo = screen.getByAltText('Turkish Airlines');
    expect(logo).toHaveAttribute('src', image_url);
    expect(logo).toHaveClass('h-auto', 'w-auto', 'max-h-10', 'max-w-[110px]', 'object-contain');
    expect(screen.queryByText('Turkish Airlines')).toBeNull();
  });

  it('shows the name of an airline without a known logo', async () => {
    await renderDeparture([
      { ...OUTBOUND, airline: 'Turkish Airlines', airline_ref: { iata_code: 'TK' } },
    ]);

    expect(screen.queryByAltText('Saudi Arabian Airlines')).toBeNull();
    expect(screen.getByText('Turkish Airlines')).toBeInTheDocument();
  });

  it('shows the flight duration texts of the trip in the middle of the strips', async () => {
    const { container } = await renderDeparture(
      [OUTBOUND, RETURN],
      [
        { label: 'Vluchtduur heen', value: '10u 45m (Via Jeddah)' },
        { label: 'Vluchtduur terug', value: '6u 00m (Nonstop)' },
      ],
    );

    expect(within(container).getByText('10u 45m (Via Jeddah)')).toBeInTheDocument();
    expect(within(container).getByText('6u 00m (Nonstop)')).toBeInTheDocument();
  });
});
