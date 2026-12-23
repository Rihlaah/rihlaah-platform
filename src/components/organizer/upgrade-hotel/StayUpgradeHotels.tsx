'use client';

import { useLocale } from 'next-intl';

import { hotelOptions } from '@/lib/utils/accommodation-options';
import { missingUpgradeRoomTypes, upgradeHotelsOf } from '@/lib/utils/upgrade-hotels';

import AddUpgradeHotelLine from './AddUpgradeHotelLine';
import UpgradeHotelBlock from './UpgradeHotelBlock';

import type { Accommodation, City } from '@/lib/types';
import type { BookableRoomType } from '@/lib/utils/upgrade-hotels';

export interface StayRow {
  id: string;
  city: string;
  hotel_name: string;
  upgrade_of_id?: string | null;
  check_in_date?: string;
  check_in_time?: string;
  check_out_date?: string;
  check_out_time?: string;
}

interface StayUpgradeHotelsProps<Row extends StayRow> {
  /** The standard stay as shown now. */
  standard: Row;
  /** Every stay of the trip, as shown now. */
  rows: Row[];
  cities: City[];
  accommodations: Accommodation[];
  /** Room types per stay id; a stay that is not loaded yet raises no warning. */
  roomTypes?: Record<string, BookableRoomType[] | undefined>;
  prices?: Map<string, number>;
  /** Present while the stay is being edited. `removedId` is a stored stay to delete. */
  onChange?: (rows: Row[], removedId?: string) => void;
  /** An archived trip shows the add line locked. */
  locked?: boolean;
}

function formatMoment(locale: string, date?: string, time?: string): string {
  if (!date) {
    return '';
  }
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(
    new Date(`${date}T12:00:00`),
  );
  return [day, time?.slice(0, 5)].filter(Boolean).join(' ');
}

function newUpgradeRow<Row extends StayRow>(standard: Row): Row {
  return {
    id: `new-upgrade-${Date.now()}`,
    city: standard.city,
    hotel_name: '',
    upgrade_of_id: standard.id,
  } as Row;
}

/** What can be changed about an upgrade row while its stay is edited. */
function editActions<Row extends StayRow>(props: StayUpgradeHotelsProps<Row>, upgrade: Row) {
  const { standard, rows, cities, accommodations, onChange } = props;
  if (!onChange) {
    return undefined;
  }
  const options = hotelOptions({
    accommodations,
    cities,
    cityName: standard.city,
    currentHotelName: upgrade.hotel_name,
  }).filter((option) => option.value !== standard.hotel_name);
  return {
    options,
    onHotelChange: (hotelName: string) =>
      onChange(
        rows.map((row) => (row.id === upgrade.id ? { ...row, hotel_name: hotelName } : row)),
      ),
    onRemove: () =>
      onChange(
        rows.filter((row) => row.id !== upgrade.id),
        upgrade.id.startsWith('new-') ? undefined : upgrade.id,
      ),
  };
}

/** The upgrade hotel of one city and the line that adds it (card #801). */
export default function StayUpgradeHotels<Row extends StayRow>(props: StayUpgradeHotelsProps<Row>) {
  const { standard, rows, roomTypes, prices, onChange, locked } = props;
  const locale = useLocale();
  const upgrades = upgradeHotelsOf(rows, standard.id);
  const from = formatMoment(locale, standard.check_in_date, standard.check_in_time);
  const until = formatMoment(locale, standard.check_out_date, standard.check_out_time);
  const follows = from && until ? { from, until } : null;

  const missing = (upgradeId: string) => {
    const standardTypes = roomTypes?.[standard.id];
    const upgradeTypes = roomTypes?.[upgradeId];
    return standardTypes && upgradeTypes
      ? missingUpgradeRoomTypes(standardTypes, upgradeTypes)
      : [];
  };

  return (
    <>
      {upgrades.map((upgrade) => (
        <UpgradeHotelBlock
          key={upgrade.id}
          standardName={standard.hotel_name}
          hotelName={upgrade.hotel_name}
          price={prices?.get(upgrade.id)}
          follows={follows}
          missingRoomTypes={missing(upgrade.id)}
          edit={editActions(props, upgrade)}
        />
      ))}
      {upgrades.length === 0 && (onChange || locked) && (
        <AddUpgradeHotelLine
          onAdd={onChange && (() => onChange([...rows, newUpgradeRow(standard)]))}
        />
      )}
    </>
  );
}
