import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// Card #297: axe "color-contrast" (serious) findings from the UC catalog.
// Tailwind v4 on white: yellow-400 1.6:1, yellow-500 1.9:1, yellow-600 2.9:1,
// red-500 3.8:1, green-600 3.2:1; text-brand-text (#a65f00) 4.9:1,
// text-on-brand (gray-900) on yellow-400/500 >= 10:1, red-700 6.4:1,
// green-700 4.9:1.
function source(path: string): string {
  return readFileSync(join(process.cwd(), path), 'utf8');
}

// Class strings in the source, each as a set of classes (prettier sorts them).
function classLists(code: string): Set<string>[] {
  const literals = code.match(/(['"`])[^'"`]*\1/g) ?? [];
  return literals.map((literal) => new Set(literal.slice(1, -1).split(/\s+/)));
}

function hasClassList(code: string, classes: string[]): boolean {
  return classLists(code).some((list) => classes.every((name) => list.has(name)));
}

describe('UC-PLAT-668: meldingen tabs and category filters', () => {
  const page = source('src/app/dashboard/organisator/meldingen/page.tsx');

  it('renders the active tab in the accessible brand text colour', () => {
    expect(page).not.toContain('text-yellow-600');
    expect(hasClassList(page, ['border-yellow-500', 'text-brand-text'])).toBe(true);
  });

  it('renders a selected category with dark text on the yellow', () => {
    expect(hasClassList(page, ['bg-yellow-500', 'text-white'])).toBe(false);
    expect(hasClassList(page, ['bg-yellow-500', 'text-on-brand'])).toBe(true);
  });
});

describe('UC-PLAT-331: pilgrim list buttons and trip page remove buttons', () => {
  const pilgrimList = source('src/app/dashboard/organisator/pelgrims/page.tsx');
  // Card #636: the remove button moved into its own component.
  const tripPage = source('src/components/dashboard/TripPilgrimBooking.tsx');

  it('renders the yellow pilgrim list buttons with dark text', () => {
    expect(hasClassList(pilgrimList, ['bg-yellow-400', 'text-white'])).toBe(false);
    expect(hasClassList(pilgrimList, ['bg-yellow-400', 'text-on-brand'])).toBe(true);
  });

  it('renders the "Verwijder" pilgrim buttons in red-700 text', () => {
    expect(hasClassList(tripPage, ['border-red-500', 'py-1.5', 'text-red-500'])).toBe(false);
    expect(hasClassList(tripPage, ['border-red-500', 'py-1.5', 'text-red-700'])).toBe(true);
  });
});

describe('UC-PLAT-246: booking detail page and cancel modal', () => {
  const bookingPage = source('src/app/dashboard/organisator/boekingen/[id]/page.tsx');
  const cancelModal = source('src/components/modals/CancelBookingModal.tsx');

  it('renders the paid status in green-700', () => {
    expect(bookingPage).toMatch(/case 'paid':\s+return 'text-green-700';/);
  });

  it('uses no green-600 in the cancel modal', () => {
    expect(cancelModal).not.toContain('text-green-600');
  });

  it('labels every booking detail table as a scroll region', () => {
    // Card #636: PilgrimsCard moved out of the page into its own component.
    const pilgrimsCard = source('src/components/organizer/PilgrimsCard.tsx');
    expect((bookingPage + pilgrimsCard).match(/scrollRegionLabel="/g)).toHaveLength(3);
  });
});

describe('UC-PLAT-247: mijn organisatie yellow text', () => {
  const page = source('src/app/dashboard/organisator/mijn-organisatie/page.tsx');

  it('renders no yellow-400 text (1.6:1 on white)', () => {
    expect(page).not.toMatch(/(^|[\s'"`])text-yellow-400([\s'"`]|$)/m);
  });

  it('keeps the yellow-400 border on the outlined button with yellow-700 text', () => {
    expect(hasClassList(page, ['border-yellow-400', 'bg-white', 'text-yellow-700'])).toBe(true);
  });
});
