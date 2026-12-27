import { dutchText } from '@/lib/i18n/dutch-text';
import { customAnswersOf } from '@/lib/services/hajj/custom-answers';
import { parseDisplayStatus } from '@/lib/services/hajj-dashboard/registration-status';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';
import type { HajjCustomQuestion } from '@/lib/types/hajj';

// Card #683: the CSV of the Hajj registrations of a season, built for the Dutch Excel: UTF-8 with a
// BOM, `;` as separator, CRLF, every field quoted. A value that Excel would take for a formula gets
// a leading apostrophe, so a phone number "+31612345678" is written as "'+31612345678".
// Card #703: the headings and the labels for gender and yes / no follow the organiser's language
// (`translate` reads `hajj.csv`; Dutch without one); names, numbers and the date stay as they are.

const BOM = '﻿';
const SEPARATOR = ';';
const LINE_END = '\r\n';
const FORMULA_TRIGGERS = ['=', '+', '-', '@', '\t', '\r'];
const AMSTERDAM_TIME_ZONE = 'Europe/Amsterdam';

const HEADER_KEYS = [
  'registrationNumber',
  'firstName',
  'lastName',
  'gender',
  'email',
  'phone',
  'passportNumber',
  'companionCount',
  'photo',
  'passportCopy',
  'createdAt',
  'status',
  'package',
];

const DUTCH = dutchText('hajj.csv');

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: AMSTERDAM_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Stands for "not asked any more"; on its own it is no formula. */
const NOT_APPLICABLE = '-';
/** Card #764: nothing is still expected from these registrations. */
const CLOSED_STATUSES = ['no_package', 'cancelled', 'converted'];

function neutralise(value: string): string {
  const isFormula =
    value !== NOT_APPLICABLE && FORMULA_TRIGGERS.some((trigger) => value.startsWith(trigger));
  const prefixed = isFormula ? `'${value}` : value;
  return prefixed.replace(/\r\n|\r|\n/g, ' ');
}

function field(value: string): string {
  return `"${neutralise(value).replace(/"/g, '""')}"`;
}

function genderLabel(gender: HajjListRpcRow['main_gender'], translate: Translate): string {
  if (gender === 'male') {
    return translate('male');
  }
  return gender === 'female' ? translate('female') : '';
}

function yesNo(value: boolean, translate: Translate): string {
  return value ? translate('yes') : translate('no');
}

/** Whether a document is there; a missing one of a closed registration is not a "no". */
function documentCell(isPresent: boolean, row: HajjListRpcRow, translate: Translate): string {
  return !isPresent && CLOSED_STATUSES.includes(row.status)
    ? NOT_APPLICABLE
    : yesNo(isPresent, translate);
}

/** `dd-mm-jjjj uu:mm` in the time of Amsterdam. */
export function formatAmsterdamDateTime(isoTimestamp: string): string {
  const parts = Object.fromEntries(
    dateTimeFormat.formatToParts(new Date(isoTimestamp)).map((part) => [part.type, part.value]),
  );
  return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute}`;
}

/** The same status as the list and its tabs. */
function statusLabel(row: HajjListRpcRow, translate: Translate): string {
  const status = parseDisplayStatus(row.display_status);
  return status ? translate(`status.${status}`) : row.status;
}

function hasMainBooker(row: HajjListRpcRow): boolean {
  return `${row.main_first_name ?? ''}${row.main_last_name ?? ''}`.trim() !== '';
}

/** The organiser's own questions (one column each) and the `extras` of every registration. */
export interface CsvCustomAnswers {
  questions: HajjCustomQuestion[];
  extrasById: Map<string, unknown>;
}

function customCells(
  row: HajjListRpcRow,
  custom: CsvCustomAnswers | undefined,
  translate: Translate,
): string[] {
  if (!custom) {
    return [];
  }
  const lines = customAnswersOf(
    { custom_questions: custom.questions },
    custom.extrasById.get(row.registration_id),
  );
  return lines.map(({ answer }) => {
    if (typeof answer === 'boolean') {
      return yesNo(answer, translate);
    }
    return answer ?? '';
  });
}

function toCells(row: HajjListRpcRow, translate: Translate, custom?: CsvCustomAnswers): string[] {
  const main = hasMainBooker(row);
  return [
    row.registration_number,
    (main ? row.main_first_name : row.contact_first_name) ?? '',
    (main ? row.main_last_name : row.contact_last_name) ?? '',
    genderLabel(row.main_gender, translate),
    row.contact_email,
    row.contact_phone,
    row.main_passport_number ?? '',
    String(row.companion_count),
    documentCell(row.has_photo, row, translate),
    documentCell(row.has_passport_copy, row, translate),
    formatAmsterdamDateTime(row.created_at),
    statusLabel(row, translate),
    row.package_name ?? '',
    ...customCells(row, custom, translate),
  ];
}

function toLine(cells: string[]): string {
  return cells.map(field).join(SEPARATOR);
}

export function buildHajjRegistrationsCsv(
  rows: HajjListRpcRow[],
  translate: Translate = DUTCH,
  custom?: CsvCustomAnswers,
): string {
  const headers = [
    ...HEADER_KEYS.map((key) => translate(`headers.${key}`)),
    ...(custom?.questions.map((question) => question.label) ?? []),
  ];
  const lines = [headers, ...rows.map((row) => toCells(row, translate, custom))].map(toLine);
  return `${BOM}${lines.join(LINE_END)}${LINE_END}`;
}
