'use client';

import { useSelectedLayoutSegments } from 'next/navigation';

import AppVersionFooter from './AppVersionFooter';

const PUBLIC_BOOKING_RESULT_SEGMENTS = ['success', 'cancel', 'return'];

// Route groups such as `(public)` are part of the selected layout segments,
// but the plain `book`, `pay` and `booking/*` checks keep this correct if that
// ever changes.
function isPublicCustomerFlow(segments: string[]): boolean {
  const [first, second] = segments;
  if (first === '(public)' || first === 'book' || first === 'pay') {
    return true;
  }
  return first === 'booking' && PUBLIC_BOOKING_RESULT_SEGMENTS.includes(second ?? '');
}

export default function AppVersionFooterGate() {
  const segments = useSelectedLayoutSegments();
  if (isPublicCustomerFlow(segments)) {
    return null;
  }
  return <AppVersionFooter />;
}
