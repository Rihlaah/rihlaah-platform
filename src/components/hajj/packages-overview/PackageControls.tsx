'use client';

import { useTranslations } from 'next-intl';

import type { HajjPackagesTable } from '@/hooks/useHajjPackagesTable';
import type { OverviewSectionView } from '@/lib/services/hajj-overview/overview-section-view';

// The room type switch and the sorting.

interface SegmentedProps<Key extends string> {
  id: string;
  label: string;
  segments: { key: Key; name: string }[];
  pressed: Key | null;
  onPress: (key: Key) => void;
}

function Segmented<Key extends string>(props: SegmentedProps<Key>) {
  return (
    <div className="hajj-packages__control">
      <span id={props.id}>{props.label}</span>
      <div className="hajj-packages__segments" role="group" aria-labelledby={props.id}>
        {props.segments.map((segment) => (
          <button
            key={segment.key}
            type="button"
            className="hajj-packages__segment"
            aria-pressed={segment.key === props.pressed}
            onClick={() => props.onPress(segment.key)}
          >
            {segment.name}
          </button>
        ))}
      </div>
    </div>
  );
}

interface ControlsProps {
  roomTypes: OverviewSectionView['roomTypes'];
  table: HajjPackagesTable;
}

export default function PackageControls({ roomTypes, table }: ControlsProps) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <div className="hajj-packages__controls">
      {roomTypes.length > 0 && (
        <Segmented
          id="pakketten-room"
          label={translate('roomType')}
          segments={roomTypes}
          pressed={table.room}
          onPress={table.setRoom}
        />
      )}
      <Segmented
        id="pakketten-sort"
        label={translate('sortBy')}
        segments={[
          { key: 'order' as const, name: translate('sortPackage') },
          { key: 'price' as const, name: translate('sortPrice') },
        ]}
        pressed={table.sort}
        onPress={table.setSort}
      />
    </div>
  );
}
