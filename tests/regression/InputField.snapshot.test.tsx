import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import InputField from '@/components/forms/InputField';

// Regression snapshots capture the current rendered HTML structure.
// If a visual regression is introduced, these tests will catch it.
//
// When deliberately changing styles or markup, run:
//   vitest run --update-snapshots
// and commit the updated snapshot alongside the code change.
//
// Phase 4 TODO: Replace with Playwright visual regression screenshots
// for pixel-perfect cross-browser comparison.

describe('InputField snapshots', () => {
  it('matches snapshot: default state', () => {
    const { container } = render(
      <InputField value="" onChange={vi.fn()} placeholder="Naam" />,
    );
    expect(container.firstChild).toMatchSnapshot();
  });

  it('matches snapshot: disabled state', () => {
    const { container } = render(
      <InputField value="Read only" onChange={vi.fn()} disabled />,
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});
