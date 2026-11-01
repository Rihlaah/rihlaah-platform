import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AppVersionFooterGate from '@/components/layout/AppVersionFooterGate';

const segmentsMock = vi.hoisted(() => vi.fn<() => string[]>());

vi.mock('next/navigation', () => ({
  useSelectedLayoutSegments: segmentsMock,
}));

vi.mock('@/components/layout/AppVersionFooter', () => ({
  default: () => <footer>version footer</footer>,
}));

describe('AppVersionFooterGate', () => {
  beforeEach(() => {
    segmentsMock.mockReset();
  });

  it.each([
    [['(public)', 'book', '[orgSlug]', '[tripSlug]']],
    [['book', 'my-org', 'my-trip']],
    [['pay', 'abc']],
    [['booking', 'success']],
    [['booking', 'cancel']],
    [['booking', 'return']],
  ])('hides the footer for %j', (segments) => {
    segmentsMock.mockReturnValue(segments);
    render(<AppVersionFooterGate />);
    expect(screen.queryByText('version footer')).not.toBeInTheDocument();
  });

  it.each([[['booking', 'complete-profile']], [['dashboard', 'organisator']], [[]]])(
    'shows the footer for %j',
    (segments) => {
      segmentsMock.mockReturnValue(segments);
      render(<AppVersionFooterGate />);
      expect(screen.getByText('version footer')).toBeInTheDocument();
    },
  );
});
