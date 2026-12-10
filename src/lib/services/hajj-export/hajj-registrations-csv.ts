import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';

// Card #683: the CSV of the Hajj registrations of a season, built for the Dutch Excel: UTF-8 with a
// BOM, `;` as separator, CRLF, every field quoted. A value that Excel would take for a formula gets
// a leading apostrophe, so a phone number "+31612345678" is written as "'+31612345678".

const BOM = '﻿';
const SEPARATOR = ';';
const LINE_END = '\r\n';
const FORMULA_TRIGGERS = ['=', '+', '-', '@', '\t', '\r'];
const AMSTERDAM_TIME_ZONE = 'Europe/Amsterdam';

const HEADERS = [
  'Aanmeldnummer',
  'Voornaam',
  'Achternaam',
  'Geslacht',
  'E-mail',
  'Telefoon',
  'Paspoortnummer',
  'Aantal medereizigers',
  'Pasfoto',
  'Paspoortkopie',
  'Aangemeld op',
];

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: AMSTERDAM_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function neutralise(value: string): string {
  const prefixed = FORMULA_TRIGGERS.some((trigger) => value.startsWith(trigger))
    ? `'${value}`
    : value;
  return prefixed.replace(/\r\n|\r|\n/g, ' ');
}

function field(value: string): string {
  return `"${neutralise(value).replace(/"/g, '""')}"`;
}

function genderLabel(gender: HajjListRpcRow['main_gender']): string {
  if (gender === 'male') {
    return 'Man';
  }
  return gender === 'female' ? 'Vrouw' : '';
}

function yesNo(value: boolean): string {
  return value ? 'ja' : 'nee';
}

/** `dd-mm-jjjj uu:mm` in the time of Amsterdam. */
export function formatAmsterdamDateTime(isoTimestamp: string): string {
  const parts = Object.fromEntries(
    dateTimeFormat.formatToParts(new Date(isoTimestamp)).map((part) => [part.type, part.value]),
  );
  return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute}`;
}

function hasMainBooker(row: HajjListRpcRow): boolean {
  return `${row.main_first_name ?? ''}${row.main_last_name ?? ''}`.trim() !== '';
}

function toCells(row: HajjListRpcRow): string[] {
  const main = hasMainBooker(row);
  return [
    row.registration_number,
    (main ? row.main_first_name : row.contact_first_name) ?? '',
    (main ? row.main_last_name : row.contact_last_name) ?? '',
    genderLabel(row.main_gender),
    row.contact_email,
    row.contact_phone,
    row.main_passport_number ?? '',
    String(row.companion_count),
    yesNo(row.has_photo),
    yesNo(row.has_passport_copy),
    formatAmsterdamDateTime(row.created_at),
  ];
}

function toLine(cells: string[]): string {
  return cells.map(field).join(SEPARATOR);
}

export function buildHajjRegistrationsCsv(rows: HajjListRpcRow[]): string {
  const lines = [HEADERS, ...rows.map(toCells)].map(toLine);
  return `${BOM}${lines.join(LINE_END)}${LINE_END}`;
}
