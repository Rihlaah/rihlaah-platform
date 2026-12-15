import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import OnlineBookableToggle from '@/components/organizer/OnlineBookableToggle';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const DEPARTED_TRIP_TOGGLE_TOOLTIP =
  'Deze reis kan niet meer online worden gepubliceerd, omdat de reis al is gestart.';

// Card #579: "Reis online boekbaar" is off, disabled and explained for a
// departed trip; a future trip keeps the switch as before.

function renderToggle(props: Partial<Parameters<typeof OnlineBookableToggle>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <OnlineBookableToggle
      checked={true}
      editing={true}
      tripHasDeparted={false}
      onChange={onChange}
      {...props}
    />,
    { wrapper },
  );
  return onChange;
}

describe('OnlineBookableToggle', () => {
  it('lets the organizer switch a future trip in edit mode, without a tooltip', () => {
    const onChange = renderToggle();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Reis online boekbaar' }));

    expect(onChange).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows a departed trip as off and disabled, even when stored on', () => {
    const onChange = renderToggle({ tripHasDeparted: true });

    const control = screen.getByRole('switch', { name: 'Reis online boekbaar' });
    fireEvent.click(control);

    expect(control).toHaveAttribute('aria-checked', 'false');
    expect(control).toHaveAttribute('aria-disabled', 'true');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('explains why with the tooltip text, shown on tap', () => {
    renderToggle({ tripHasDeparted: true, editing: false });

    const control = screen.getByRole('switch', { name: 'Reis online boekbaar' });
    const tooltip = screen.getByRole('tooltip', { hidden: true });
    fireEvent.click(control);

    expect(tooltip).toHaveTextContent(DEPARTED_TRIP_TOGGLE_TOOLTIP);
    expect(DEPARTED_TRIP_TOGGLE_TOOLTIP).toBe(
      'Deze reis kan niet meer online worden gepubliceerd, omdat de reis al is gestart.',
    );
    expect(control).toHaveAccessibleDescription(DEPARTED_TRIP_TOGGLE_TOOLTIP);
    expect(tooltip).toHaveClass('block');
  });
});
