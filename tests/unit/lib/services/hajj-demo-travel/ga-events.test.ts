import { describe, expect, it, vi } from 'vitest';

import { createHajjGaTracker } from '@/lib/services/hajj-demo-travel/ga-events';

function tracker() {
  const send = vi.fn();
  return { send, ga: createHajjGaTracker('hadj-2027', send) };
}

describe('createHajjGaTracker', () => {
  it('reports the steps the visitor opens, once each, not the step the page opens on', () => {
    const { send, ga } = tracker();
    for (const stepKey of ['aanmelden', 'documenten-klaarzetten', 'documenten-klaarzetten']) {
      ga.track('step_view', { stepKey });
    }
    expect(send.mock.calls).toEqual([
      ['hajj_step_view', { season: 'hadj-2027', step_key: 'documenten-klaarzetten' }],
    ]);
  });

  it('reports the start, the photos and the registration without personal data', () => {
    const { send, ga } = tracker();
    ga.track('form_start');
    ga.track('photo_added', { target: 'pasfoto' });
    ga.registered(2);
    expect(send.mock.calls).toEqual([
      ['hajj_registration_start', { season: 'hadj-2027' }],
      ['hajj_photo_tool_used', { season: 'hadj-2027', kind: 'pasfoto' }],
      ['hajj_registration_submit', { season: 'hadj-2027', companions: 2 }],
    ]);
  });

  it('leaves the events that only our own statistics count', () => {
    const { send, ga } = tracker();
    ga.track('faq_open', { target: '1' });
    ga.track('submit_attempt');
    expect(send).not.toHaveBeenCalled();
  });
});
