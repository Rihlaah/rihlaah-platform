import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import MobilePersonsStep from '@/components/booking/MobilePersonsStep';
import MobilePricingBar from '@/components/booking/MobilePricingBar';
import MobileRoomsStep from '@/components/booking/MobileRoomsStep';
import MobileTimeline from '@/components/booking/MobileTimeline';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { PersonTypeConfig } from '@/lib/types/person-type';

// Card #703: the mobile booking steps of the default page in English and
// Arabic. Names typed by the organisation are shown as typed; Dutch is covered
// by the existing tests of the booking flow.

const personTypes: PersonTypeConfig[] = [
  { name: 'Volwassen', active: true, sortOrder: 1, price_rule: { kind: 'none' }, room_places: 1 },
  {
    name: 'Kind zonder bed',
    active: true,
    sortOrder: 2,
    price_rule: { kind: 'fixed', amount: 1375 },
    room_places: 0,
  },
];

const roomtypes = [
  { id: 'rt-1', room_type: 'Tweepersoonskamer', price_per_person: 1500, is_bookable: true },
];

const extras = [
  { id: 'ex-1', code: 'visa', name: 'Visumservice', unit_price: 90, is_active: true },
];

const accommodations = [{ check_in_date: '2027-03-01', hotel_name: 'Hilton', city: 'Makkah' }];

const twoCityStay = [
  {
    check_in_date: '2027-03-01',
    check_out_date: '2027-03-02',
    hotel_name: 'Hilton',
    city: 'Makkah',
  },
  {
    check_in_date: '2027-03-02',
    check_out_date: '2027-03-03',
    hotel_name: 'Pullman',
    city: 'Madinah',
  },
];
const busBetweenCities = [
  { transport_date: '2027-03-02', route_name: 'Bus Makkah > Madinah', transport_type: 'bus' },
];

function renderTransportTimeline(wrapper: Awaited<ReturnType<typeof intlWrapper>>) {
  return render(
    <MobileTimeline
      trip={{ start_date: '2027-03-01', end_date: '2027-03-03' }}
      days={days}
      flights={[]}
      accommodations={twoCityStay}
      transport={busBetweenCities}
      activities={[]}
      buttonColor="#16a34a"
    />,
    { wrapper },
  );
}

const days = [new Date(2027, 2, 1, 12), new Date(2027, 2, 2, 12), new Date(2027, 2, 3, 12)];

describe('mobile steps in English', () => {
  it('words the persons step with the price rule and the counter buttons', async () => {
    render(
      <MobilePersonsStep
        personsList={personTypes}
        travelers={{}}
        updateTraveler={vi.fn()}
        isSoldOut={false}
        backgroundColor="#f3f4f6"
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByRole('heading', { name: '1. Number of people' })).toBeInTheDocument();
    expect(screen.getByText('Fixed price €1,375')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'More' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Less' })).toHaveLength(2);
  });

  it('words the rooms step with the price per person', async () => {
    render(
      <MobileRoomsStep
        roomtypes={roomtypes}
        selectedRooms={{}}
        updateRoom={vi.fn()}
        trackEvent={vi.fn(async () => {})}
        isSoldOut={false}
        backgroundColor="#f3f4f6"
        buttonColor="#16a34a"
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByRole('heading', { name: '2. Room selection' })).toBeInTheDocument();
    expect(screen.getByText('Tweepersoonskamer')).toBeInTheDocument();
    expect(screen.getByText(/p\.p\./)).toBeInTheDocument();
  });

  it('words the extras step', async () => {
    render(
      <MobileExtrasStep
        persons={{ all: 2, withBed: 2 }}
        extras={extras}
        selectedExtras={{}}
        updateExtra={vi.fn()}
        isSoldOut={false}
        backgroundColor="#f3f4f6"
        buttonColor="#16a34a"
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByRole('heading', { name: '3. Extras' })).toBeInTheDocument();
    expect(screen.getByText('Visumservice')).toBeInTheDocument();
  });

  it('words the timeline with the stay and the night count', async () => {
    render(
      <MobileTimeline
        trip={{ start_date: '2027-03-01', end_date: '2027-03-03' }}
        days={days}
        flights={[]}
        accommodations={[{ ...accommodations[0], check_out_date: '2027-03-03' }]}
        transport={[]}
        activities={[]}
        buttonColor="#16a34a"
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(
      screen.getByRole('heading', { name: 'This is what your trip looks like' }),
    ).toBeVisible();
    expect(screen.getByText('2 nights')).toBeInTheDocument();
  });

  it('labels the transfer between two cities with a right-pointing arrow', async () => {
    renderTransportTimeline(await intlWrapper('en'));

    expect(screen.getByText('Makkah \u2192 Madinah')).toBeInTheDocument();
  });

  it('shows the total with the euro in front', async () => {
    render(
      <MobilePricingBar
        selectedRooms={{ 'room-0': 2 }}
        selectedExtras={{}}
        roomtypes={roomtypes}
        extras={extras}
        buttonColor="#16a34a"
      />,
      { wrapper: await intlWrapper('en') },
    );

    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText('€3,000')).toBeInTheDocument();
  });
});

describe('mobile steps in Arabic', () => {
  it('words the persons step and shows the fixed price in Western digits', async () => {
    render(
      <MobilePersonsStep
        personsList={personTypes}
        travelers={{}}
        updateTraveler={vi.fn()}
        isSoldOut={false}
        backgroundColor="#f3f4f6"
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByRole('heading', { name: '1. عدد الأشخاص' })).toBeInTheDocument();
    expect(screen.getByText(/سعر ثابت/)).toHaveTextContent('1,375');
    expect(screen.getAllByRole('button', { name: 'زيادة' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'تقليل' })).toHaveLength(2);
  });

  it('words the rooms and extras steps', async () => {
    const wrapper = await intlWrapper('ar');
    const { unmount } = render(
      <MobileRoomsStep
        roomtypes={roomtypes}
        selectedRooms={{}}
        updateRoom={vi.fn()}
        trackEvent={vi.fn(async () => {})}
        isSoldOut={false}
        backgroundColor="#f3f4f6"
        buttonColor="#16a34a"
      />,
      { wrapper },
    );
    expect(screen.getByRole('heading', { name: '2. اختيار الغرفة' })).toBeInTheDocument();
    expect(screen.getByText(/للشخص/)).toBeInTheDocument();
    unmount();

    render(
      <MobileExtrasStep
        persons={{ all: 2, withBed: 2 }}
        extras={extras}
        selectedExtras={{}}
        updateExtra={vi.fn()}
        isSoldOut={false}
        backgroundColor="#f3f4f6"
        buttonColor="#16a34a"
      />,
      { wrapper },
    );
    expect(screen.getByRole('heading', { name: '3. الإضافات' })).toBeInTheDocument();
  });

  it('words the timeline with the Arabic night plural', async () => {
    render(
      <MobileTimeline
        trip={{ start_date: '2027-03-01', end_date: '2027-03-03' }}
        days={days}
        flights={[]}
        accommodations={[{ ...accommodations[0], check_out_date: '2027-03-03' }]}
        transport={[]}
        activities={[]}
        buttonColor="#16a34a"
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByRole('heading', { name: 'هكذا تبدو رحلتك' })).toBeVisible();
    expect(screen.getByText('ليلتان')).toBeInTheDocument();
  });

  it('points the transfer arrow left and isolates each city in right-to-left reading', async () => {
    renderTransportTimeline(await intlWrapper('ar'));

    expect(screen.getByText('\u2068Makkah\u2069 \u2190 \u2068Madinah\u2069')).toBeInTheDocument();
  });

  it('shows the total left-to-right with the euro after it', async () => {
    render(
      <MobilePricingBar
        selectedRooms={{ 'room-0': 2 }}
        selectedExtras={{}}
        roomtypes={roomtypes}
        extras={extras}
        buttonColor="#16a34a"
      />,
      { wrapper: await intlWrapper('ar') },
    );

    expect(screen.getByText('الإجمالي')).toBeInTheDocument();
    expect(screen.getByText(/3,000/)).toHaveTextContent('3,000');
  });
});
