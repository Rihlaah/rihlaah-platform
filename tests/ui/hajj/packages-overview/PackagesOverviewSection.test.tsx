import { renderToStaticMarkup } from 'react-dom/server';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';

import PackagesOverviewSection from '@/components/hajj/packages-overview/PackagesOverviewSection';

import { OVERVIEW, PACKAGE_201 } from '../../../stubs/hajj-overview-view';
import { intlWrapper } from '../../../stubs/intl-wrapper';

// "Hadjpakketten" on the public Hajj page: a comparison table with a room type switch, sorting and
// rows that open. Everything is in the HTML before any script runs.

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const section = <PackagesOverviewSection overview={OVERVIEW} year="2027" />;
const rowOf = (name: RegExp) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const order = () =>
  screen
    .getAllByRole('button', { expanded: false })
    .map((row) => row.getAttribute('aria-controls'));

describe('PackagesOverviewSection', () => {
  it('is in the HTML in full before any script runs', () => {
    const Wrapper = wrapper;
    const html = renderToStaticMarkup(<Wrapper>{section}</Wrapper>);

    for (const text of [
      'Hadjpakketten',
      'Millennium Al Aqeeq Hotel',
      'Voco Makkah by IHG',
      'AMS 15:40',
      '63.168,30',
      'Onder voorbehoud',
      'vlucht 6.208 SAR',
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toContain('id="pakketten"');
    expect(html).not.toContain('aria-expanded');
  });

  it('is titled with the year and says the prices are in riyal', () => {
    render(section, { wrapper });

    expect(screen.getByRole('region', { name: 'Hadjpakketten 2027' })).toBeInTheDocument();
    expect(screen.getByText(/Alle prijzen in Saoedische riyal \(SAR\)/)).toBeInTheDocument();
  });

  it('starts with every row closed and opens one with the keyboard', async () => {
    render(section, { wrapper });
    const row = rowOf(/Pakket\s?103/);
    expect(row).toHaveAttribute('aria-expanded', 'false');

    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(row).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard(' ');
    expect(row).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the price of the chosen room type', async () => {
    render(section, { wrapper });
    const row = rowOf(/Pakket\s?103/);
    const shown = () =>
      [...row.querySelectorAll<HTMLElement>('.hajj-packages__price > span')]
        .filter((price) => !price.hidden)
        .map((price) => price.textContent);
    expect(shown()).toEqual(['Prijs 4-persoons in SAR: 49.096,87']);

    await press('2-persoons');

    expect(shown()).toEqual(['Prijs 2-persoons in SAR: 63.168,30']);
    expect(screen.getByRole('button', { name: '2-persoons' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('sorts by the price of the chosen room type, without one last', async () => {
    render(section, { wrapper });
    expect(order()).toEqual(['pakket-p-103', 'pakket-p-201']);

    await press('Prijs');
    expect(order()).toEqual(['pakket-p-201', 'pakket-p-103']);

    await press('3-persoons');
    expect(order()).toEqual(['pakket-p-103', 'pakket-p-201']);

    await press('Pakket');
    expect(order()).toEqual(['pakket-p-103', 'pakket-p-201']);
  });

  it('has a price table per package, one column per airline when there are several', () => {
    render(section, { wrapper });
    const detail = document.getElementById('pakket-p-201')!;
    const table = within(detail).getByRole('table');

    expect(within(table).getByRole('columnheader', { name: /Prijs Emirates/ })).toBeInTheDocument();
    expect(within(table).getByRole('rowheader', { name: '2-persoonskamer' })).toBeInTheDocument();
    expect(within(table).getAllByText('Niet beschikbaar').length).toBeGreaterThan(0);
  });

  it('shows the logo in place of the name of an airline that has one', () => {
    const [emirates, egyptair] = PACKAGE_201.flights;
    const flights = [{ ...emirates, airlineImageUrl: 'https://img.test/ek.png' }, { ...egyptair }];
    const overview = { ...OVERVIEW, items: [{ ...PACKAGE_201, flights }] };
    render(<PackagesOverviewSection overview={overview} year="2027" />, { wrapper });

    const logos = [...document.querySelectorAll('.hajj-packages__airline img')];

    // The row, the "Vlucht" detail and the flight times heading (that one needs a note or times).
    expect(logos).toHaveLength(3);
    for (const logo of logos) {
      expect(logo).toHaveAttribute('src', 'https://img.test/ek.png');
      expect(logo).toHaveAttribute('alt', 'Emirates');
      expect(logo).toHaveAttribute('title', 'Emirates');
      expect(logo).toHaveAttribute('loading', 'lazy');
      expect(logo).toHaveAttribute('width', '28');
      expect(logo).toHaveAttribute('height', '28');
      expect(logo.parentElement).toHaveTextContent(/^$/);
    }
  });

  it('shows the name alone, without any image, for an airline without a logo', () => {
    render(section, { wrapper });

    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('.hajj-packages__airline')).toBeNull();
    expect(screen.getByText('Emirates · EgyptAir')).toBeInTheDocument();
  });
});
