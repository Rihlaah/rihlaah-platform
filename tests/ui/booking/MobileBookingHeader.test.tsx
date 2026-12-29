import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import MobileBookingHeader from '@/components/booking/MobileBookingHeader';

import { intlRenderers } from '../../stubs/intl-render';

const { render } = intlRenderers();

/**
 * An organization that never saved its booking modal texts has
 * modal_config = NULL (e.g. the staging load-test fixture orgs). The mobile
 * header must render without feature bullets instead of crashing with
 * "Cannot read properties of null (reading 'text_field_1')".
 */
function renderHeader(modalConfig: Parameters<typeof MobileBookingHeader>[0]['modalConfig']) {
  return render(
    <MobileBookingHeader
      trip={{ trip_name: 'Umrah Oktober' }}
      formattedStartDate="1 okt"
      formattedEndDate="10 okt"
      headerImageUrl={null}
      buttonColor={null}
      backgroundColor="#ffffff"
      modalConfig={modalConfig}
      isSoldOut={false}
      minPrice={1500}
      formattedPrice="€ 1.500"
    />,
  );
}

describe('MobileBookingHeader modal config', () => {
  it('renders without feature bullets when the modal config is null', () => {
    renderHeader(null);

    expect(screen.getByText('Umrah Oktober')).toBeInTheDocument();
    expect(screen.getByText('Dikste deal!')).toBeInTheDocument();
  });

  it('lists the configured feature texts', () => {
    renderHeader({ text_field_1: 'Directe vlucht', text_field_3: 'Visum inbegrepen' });

    expect(screen.getByText('Directe vlucht')).toBeInTheDocument();
    expect(screen.getByText('Visum inbegrepen')).toBeInTheDocument();
  });
});
