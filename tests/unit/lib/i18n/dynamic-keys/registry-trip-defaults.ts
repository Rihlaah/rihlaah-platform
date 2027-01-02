import { propertyValuesOf, topKeysOf, unionOf, valuesOf } from './domains';
import { type Lookup, lookup, under } from './registry';

// Card #853: the dynamic lookups of the trip default settings page.

const PAGE = 'src/app/dashboard/organisator/reizen/instellingen';
const ACCESS_ROWS = `${PAGE}/AppAccessRows.tsx`;
const CLOCK_ROW = `${PAGE}/ClockRow.tsx`;
const DURATION_ROW = `${PAGE}/DurationRow.tsx`;
const ROOM_CARD = `${PAGE}/RoomCountCard.tsx`;
const PREVIEW = `${PAGE}/SchedulePreview.tsx`;
const EXAMPLE = `${PAGE}/schedule-example.ts`;
const FORM_HOOK = `${PAGE}/use-trip-defaults.ts`;
const DEFAULTS = 'trips.settings.defaults';
const CLOCK_FIELDS = unionOf(CLOCK_ROW, 'ClockField');
const DURATION_FIELDS = topKeysOf('src/lib/utils/trip-schedule-settings.ts', 'DURATION_COLUMNS');
const ROOM_OPTIONS = propertyValuesOf(ROOM_CARD, 'OPTIONS', 'key');

const fieldLookups = (file: string, fields: string[]): Lookup[] =>
  ['label', 'hint'].map((text) =>
    lookup(
      file,
      `translate(\`fields.\${field}.${text}\`)`,
      under('fields.', fields, `.${text}`),
      DEFAULTS,
    ),
  );

export const TRIP_DEFAULTS_LOOKUPS: Lookup[] = [
  lookup(
    ACCESS_ROWS,
    'translate(`mode.${mode}`)',
    under('mode.', valuesOf(ACCESS_ROWS, 'MODES')),
    'trips.settings.appAccess',
  ),
  ...fieldLookups(CLOCK_ROW, CLOCK_FIELDS),
  ...fieldLookups(DURATION_ROW, DURATION_FIELDS),
  ...['label', 'help'].map((text) =>
    lookup(
      ROOM_CARD,
      `translate(\`rooms.\${key}.${text}\`)`,
      under('rooms.', ROOM_OPTIONS, `.${text}`),
      DEFAULTS,
    ),
  ),
  lookup(PREVIEW, 'translate(transport)', valuesOf(PREVIEW, 'TRANSPORTS'), `${DEFAULTS}.preview`),
  lookup(PREVIEW, 'translate(heading)', unionOf(EXAMPLE, 'ExampleHeading'), `${DEFAULTS}.preview`),
  lookup(PREVIEW, 'translate(line.label)', unionOf(EXAMPLE, 'ExampleLabel'), `${DEFAULTS}.preview`),
  lookup(FORM_HOOK, 'translate(key)', unionOf(FORM_HOOK, 'SaveErrorKey'), 'trips.settings'),
];
