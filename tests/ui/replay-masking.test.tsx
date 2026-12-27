import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import DataField from '@/components/forms/DataField';
import PageTitle from '@/components/layout/PageTitle';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';

const isMasked = (text: string) => screen.getByText(text).closest('[data-ph-mask]') !== null;

describe('text that a session replay may not show', () => {
  it('masks the value of a personal data field, not its label', () => {
    render(<DataField label="Voornaam" value="Fatima" isPersonal />);

    expect(isMasked('Fatima')).toBe(true);
    expect(isMasked('Voornaam')).toBe(false);
  });

  it('masks a personal page title, not its subtitle', () => {
    render(<PageTitle title="Fatima Testpersoon" subtitle="Pelgrim" isPersonal />);

    expect(isMasked('Fatima Testpersoon')).toBe(true);
    expect(isMasked('Pelgrim')).toBe(false);
  });

  it.each([ErrorToast, SuccessToast])('masks a toast only when it names a person', (Toast) => {
    render(
      <>
        <Toast message="Verstuurd naar fatima@example.com" isPersonal />
        <Toast message="Opslaan is mislukt" />
      </>,
    );

    expect(isMasked('Verstuurd naar fatima@example.com')).toBe(true);
    expect(isMasked('Opslaan is mislukt')).toBe(false);
  });
});

// The owner debugs errors with the replays, so a mask sits on the value itself.
describe('the text mask', () => {
  const source = join(__dirname, '../../src');
  const files = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.tsx'),
  );
  const openingTags = (file: string) =>
    readFileSync(join(source, file), 'utf8').match(
      /<[A-Za-z][^<>]*\b(?:data-ph-mask\b|POSTHOG_MASK_ATTRIBUTE\])[^<>]*>/g,
    ) ?? [];

  it('is never on a page, a section or a form', () => {
    const wrappers = files.flatMap((file) =>
      openingTags(file)
        .filter((tag) => /^<(main|section|form|body)\b|min-h-screen/.test(tag))
        .map((tag) => `${file}: ${tag}`),
    );

    expect(wrappers).toEqual([]);
  });
});
