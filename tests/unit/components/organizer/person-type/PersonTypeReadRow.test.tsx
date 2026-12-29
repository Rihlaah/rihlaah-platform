import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import PersonTypeReadRow, {
  formatPriceRule,
} from '@/components/organizer/person-type/PersonTypeReadRow';

import { intlWrapper } from '../../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderInDutch(ui: React.ReactElement) {
  return render(ui, { wrapper });
}

// Card #240 slice P6: shared read-only person-type row (Personen table).

// nl-NL Intl.NumberFormat inserts a non-breaking space (U+00A0) between the
// currency symbol and the amount — normalize to a regular space for
// readable assertions.
function withoutNbsp(value: string): string {
  return value.replace(/\u00A0/g, ' ');
}

describe('formatPriceRule', () => {
  it('formats "none" as Kamerprijs', () => {
    expect(formatPriceRule({ kind: 'none' })).toBe('Kamerprijs');
  });

  it('formats "fixed" with a whole-euro amount, no decimals', () => {
    expect(withoutNbsp(formatPriceRule({ kind: 'fixed', amount: 1375 }))).toBe(
      'Vaste prijs € 1.375',
    );
  });

  it('formats "discount" with a whole-euro amount', () => {
    expect(withoutNbsp(formatPriceRule({ kind: 'discount', amount: 125 }))).toBe('Korting € 125');
  });

  it('keeps cents when the amount is not a whole euro', () => {
    expect(withoutNbsp(formatPriceRule({ kind: 'fixed', amount: 12.5 }))).toBe(
      'Vaste prijs € 12,50',
    );
  });

  it('defaults an undefined rule to Kamerprijs', () => {
    expect(formatPriceRule(undefined)).toBe('Kamerprijs');
  });
});

describe('PersonTypeReadRow', () => {
  it('renders Volgorde, Naam, Omschrijving, Prijsregel and Plaatsen', () => {
    renderInDutch(
      <table>
        <tbody>
          <PersonTypeReadRow
            person={{
              name: 'Kinderen zonder bed',
              description: '2 t/m 6 jaar',
              sortOrder: 4,
              price_rule: { kind: 'fixed', amount: 1375 },
              room_places: 0,
            }}
            index={3}
          />
        </tbody>
      </table>,
    );

    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Kinderen zonder bed')).toBeInTheDocument();
    expect(screen.getByText('2 t/m 6 jaar')).toBeInTheDocument();
    expect(screen.getByText('Vaste prijs € 1.375')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('defaults room_places to 1 when absent', () => {
    const { container } = renderInDutch(
      <table>
        <tbody>
          <PersonTypeReadRow person={{ name: 'Volwassenen' }} index={0} />
        </tbody>
      </table>,
    );
    const cells = container.querySelectorAll('td');
    // Volgorde | Naam | Omschrijving | Prijsregel | Plaatsen
    expect(cells[cells.length - 1]).toHaveTextContent('1');
  });

  it('renders the Actief toggle only when showActiveColumn is true', () => {
    const { container } = renderInDutch(
      <table>
        <tbody>
          <PersonTypeReadRow
            person={{ name: 'Volwassenen', active: true }}
            index={0}
            showActiveColumn
          />
        </tbody>
      </table>,
    );
    // 8 columns: Volgorde, Naam, Omschrijving, Categorie, Leeftijd, Prijsregel, Plaatsen, Actief.
    expect(container.querySelectorAll('td')).toHaveLength(8);
  });
});
