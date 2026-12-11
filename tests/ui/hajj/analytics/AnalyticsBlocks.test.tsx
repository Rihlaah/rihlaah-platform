import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { buildAnalyticsView } from '@/lib/services/hajj-analytics-dashboard/build-analytics-view';
import AnalyticsBlocks from '@/components/hajj/analytics/AnalyticsBlocks';

import { emptySummary, fixtureSummary, seasonContent } from '../../../stubs/hajj-analytics-summary';

import type { HajjAnalyticsSummary } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

// Card #687: the blocks of the analytics page, built from the fixture summary: numbers are text,
// every block explains itself, a missing part is left out.

const SEASON = { id: 's1', slug: 'hadj-2027', name: 'Hadj mei 2027', registrationCount: 55 };

function renderBlocks(summary: HajjAnalyticsSummary = fixtureSummary) {
  const view = buildAnalyticsView({
    summary,
    season: seasonContent(),
    seasons: [SEASON],
    selected: SEASON,
  });
  return render(<AnalyticsBlocks view={view} />);
}

function block(name: string) {
  return within(screen.getByRole('region', { name }));
}

describe('AnalyticsBlocks with data', () => {
  it('shows the four totals as text', () => {
    renderBlocks();

    expect(screen.getByText('Conversie')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByText('18,3%')).toBeInTheDocument();
    expect(screen.getByText('131')).toBeInTheDocument();
  });

  it('shows every block with its title', () => {
    renderBlocks();

    for (const title of [
      'Aanmeldfunnel',
      'Voortgang stappenplan',
      'Bezoekers en aanmeldingen per dag',
      'Herkomst',
      'Apparaten',
      'Problemen in het formulier',
    ]) {
      expect(screen.getByRole('region', { name: title })).toBeInTheDocument();
    }
  });

  it('shows the funnel with visitors, percentages, the drop between rows and the biggest drop', () => {
    renderBlocks();

    const funnel = block('Aanmeldfunnel');
    const screenReaderCopy = (text: string) =>
      funnel.getAllByText(text).filter((element) => !element.closest('[aria-hidden="true"]'));
    expect(screenReaderCopy('Pagina bekeken')).toHaveLength(1);
    expect(screenReaderCopy('300 bezoekers')).toHaveLength(1);
    expect(screenReaderCopy('100%')).toHaveLength(1);
    expect(screenReaderCopy('120 bezoekers')).toHaveLength(1);
    expect(screenReaderCopy('40%')).toHaveLength(1);
    expect(funnel.getByText('-57%')).toBeInTheDocument();
    expect(funnel.queryByText(/haakt hier af/)).not.toBeInTheDocument();
    expect(
      funnel.getByText(
        'De meeste bezoekers haken af tussen ‘Stappenplan bekeken (stap 1)’ en ‘Formulier begonnen’.',
      ),
    ).toBeInTheDocument();
  });

  it('shows the steps under their phase with both numbers as text', () => {
    renderBlocks();

    const progress = block('Voortgang stappenplan');
    expect(progress.getByText('Fase 1 · Voorbereiden met {orgName}')).toBeInTheDocument();
    const stepTwo = progress
      .getAllByRole('listitem')
      .find((item) => item.textContent?.includes('Stap 2 · Documenten klaarzetten'));
    expect(stepTwo).toHaveTextContent('190 geopend · 160 afgerond');
    expect(stepTwo).toHaveTextContent('63%');
    expect(progress.queryByText(/Geopend:/)).not.toBeInTheDocument();
    expect(progress.getByText('Geopend')).toBeInTheDocument();
    expect(progress.getByText('Afgerond')).toBeInTheDocument();
  });

  it('reads each step once for screen readers: the white copy is aria-hidden', () => {
    renderBlocks();

    const copies = block('Voortgang stappenplan').getAllByText('Stap 2 · Documenten klaarzetten');
    expect(copies.filter((copy) => !copy.closest('[aria-hidden="true"]'))).toHaveLength(1);
  });

  it('shows where visitors came from, most visitors first, with their share', () => {
    renderBlocks();

    const items = block('Herkomst').getAllByRole('listitem');
    expect(items).toHaveLength(6);
    expect(items[0]).toHaveTextContent('WhatsApp140 bezoekers47%');
    expect(items[1]).toHaveTextContent('Direct70 bezoekers23%');
    expect(items[5]).toHaveTextContent('Overig5 bezoekers2%');
  });

  it('shows the three devices in a fixed order with their share of the visitors', () => {
    renderBlocks();

    const items = block('Apparaten').getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Desktop75 bezoekers25%');
    expect(items[1]).toHaveTextContent('Mobiel210 bezoekers70%');
    expect(items[2]).toHaveTextContent('Tablet15 bezoekers5%');
  });

  it('keeps a device without visitors as a row with 0 bezoekers and 0%', () => {
    renderBlocks({ ...fixtureSummary, devices: [{ device_type: 'mobile', visitors: 300 }] });

    const items = block('Apparaten').getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Desktop0 bezoekers0%');
    expect(items[2]).toHaveTextContent('Tablet0 bezoekers0%');
  });

  it('shows the refusals of the form', () => {
    renderBlocks();

    const problems = block('Problemen in het formulier');
    expect(problems.getByRole('row', { name: /Paspoortnummer/ })).toBeInTheDocument();
    expect(problems.getByText(/170 keer op ‘Versturen’/)).toBeInTheDocument();
  });
});

describe('AnalyticsBlocks without form problems', () => {
  it('leaves the form block out', () => {
    renderBlocks({
      ...fixtureSummary,
      events: fixtureSummary.events.filter((row) => row.event_type !== 'submit_error'),
    });

    expect(
      screen.queryByRole('region', { name: 'Problemen in het formulier' }),
    ).not.toBeInTheDocument();
  });
});

describe('AnalyticsBlocks without visitors', () => {
  it('says there are no visitors yet and that measuring started on go-live', () => {
    renderBlocks(emptySummary());

    expect(screen.getByText('Nog geen bezoekers in deze periode.')).toBeInTheDocument();
    expect(
      screen.getByText(/Het meten is gestart op het moment dat deze functie live ging/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Aanmeldfunnel' })).not.toBeInTheDocument();
  });

  it('leaves out the go-live note when the season has events, just not in this period', () => {
    renderBlocks({ ...emptySummary(), first_event_at: '2026-12-02T08:14:03+00:00' });

    expect(screen.getByText('Nog geen bezoekers in deze periode.')).toBeInTheDocument();
    expect(screen.queryByText(/Het meten is gestart/)).not.toBeInTheDocument();
  });
});
