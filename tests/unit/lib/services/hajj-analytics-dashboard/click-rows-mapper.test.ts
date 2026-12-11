import { describe, expect, it } from 'vitest';

import { toClickRows } from '@/lib/services/hajj-analytics-dashboard/click-rows-mapper';

import {
  emptySummary,
  eventRow,
  fixtureSummary,
  seasonContent,
  summaryWith,
} from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Waar klikken bezoekers op": one readable row per click target.

function labelsOf(rows: Array<Partial<ReturnType<typeof eventRow>>>): string[] {
  return toClickRows(summaryWith(rows.map(eventRow)), seasonContent()).map((row) => row.label);
}

describe('toClickRows', () => {
  it('ranks the rows by visitors, highest first', () => {
    const rows = toClickRows(fixtureSummary, seasonContent());

    expect(rows[0]).toEqual({ label: 'Knop Aanmelden bovenaan', visitors: 150, clicks: 190 });
    expect(rows.map((row) => row.visitors)).toEqual(
      [...rows.map((row) => row.visitors)].sort((first, second) => second - first),
    );
  });

  it('labels the WhatsApp places', () => {
    expect(
      labelsOf([
        { event_type: 'whatsapp_click', target: 'floating', visitors: 5 },
        { event_type: 'whatsapp_click', target: 'help', visitors: 4 },
        { event_type: 'whatsapp_click', target: 'step', step_key: 'nusuk-account', visitors: 3 },
        { event_type: 'whatsapp_click', target: 'submit_feedback', visitors: 2 },
      ]),
    ).toEqual([
      'WhatsApp-knop (zwevend)',
      'WhatsApp bij hulp',
      'WhatsApp bij stap 3',
      'WhatsApp na foutmelding',
    ]);
  });

  it('labels a step link with the step number and title', () => {
    expect(
      labelsOf([{ event_type: 'step_link_click', step_key: 'nusuk-account', visitors: 1 }])[0],
    ).toMatch(/^Link in stap 3: /);
  });

  it('labels a FAQ question from the season, with a fallback for an unknown index', () => {
    const [known, unknown] = labelsOf([
      { event_type: 'faq_open', target: 'q1', visitors: 2 },
      { event_type: 'faq_open', target: 'q99', visitors: 1 },
    ]);

    expect(known).toBe('FAQ: Wat is Nusuk?');
    expect(unknown).toBe('FAQ-vraag 99');
  });

  it('labels the hero buttons, the community links and the photo tool', () => {
    expect(
      labelsOf([
        { event_type: 'hero_click', target: 'register', visitors: 6 },
        { event_type: 'hero_click', target: 'community', visitors: 5 },
        { event_type: 'community_link_click', target: 'site-footer', visitors: 4 },
        { event_type: 'photo_tool_open', target: 'pasfoto', visitors: 3 },
        { event_type: 'photo_tool_open', target: 'passport', visitors: 2 },
      ]),
    ).toEqual([
      'Knop Aanmelden bovenaan',
      'WhatsApp-community bovenaan',
      'Community-link: site footer',
      'Fototool geopend: pasfoto',
      'Fototool geopend: paspoortkopie',
    ]);
  });

  it('never crashes on an unknown step key or target', () => {
    expect(
      labelsOf([
        { event_type: 'whatsapp_click', target: 'step', step_key: 'weg', visitors: 4 },
        { event_type: 'whatsapp_click', target: 'iets-nieuws', visitors: 3 },
        { event_type: 'step_link_click', step_key: 'weg', visitors: 2 },
        { event_type: 'hero_click', target: 'nieuw', visitors: 1 },
      ]),
    ).toEqual(['WhatsApp bij een stap', 'WhatsApp-link', 'Link in een stap', 'Knop bovenaan']);
  });

  it('is empty when nothing was clicked', () => {
    expect(toClickRows(emptySummary(), seasonContent())).toEqual([]);
  });
});
