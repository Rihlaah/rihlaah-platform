/* eslint-disable no-magic-numbers -- contrast thresholds and colour fixtures */
import { describe, expect, it } from 'vitest';

import { contrastRatio, genericHajjTheme, readableTextOn } from '@/lib/utils/hajj-theme';
import { CHH_COLORS } from '@/components/booking/templates/CelebrityHolidaysHadjTheme';

const SIX_VARIABLES = [
  '--hajj-accent',
  '--hajj-accent-text',
  '--hajj-ink',
  '--hajj-muted',
  '--hajj-line',
  '--hajj-surface',
] as const;

describe('hajj theme', () => {
  it('picks a readable text colour for light and dark accents', () => {
    expect(readableTextOn('#000000')).toBe('#ffffff');
    expect(readableTextOn('#D2B252')).toBe('#111111');
    expect(readableTextOn('#b38944')).toBe('#111111');
  });

  it('gives every generic skin >= 4.5:1 text on its accent', () => {
    for (const buttonColor of ['#b38944', '#1d4ed8', '#ef4444', '#f5f5f5', null]) {
      const theme = genericHajjTheme({
        buttonColor,
        textColor: null,
        backgroundColor: null,
        headerBackgroundColor: null,
      });
      expect(
        contrastRatio(theme['--hajj-accent'], theme['--hajj-accent-text']),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('sets the six shared variables in the generic skin', () => {
    const generic = genericHajjTheme({
      buttonColor: null,
      textColor: null,
      backgroundColor: null,
      headerBackgroundColor: null,
    });
    for (const name of SIX_VARIABLES) {
      expect(generic[name]).toBeTruthy();
    }
  });

  it('falls back to the values of the default booking page', () => {
    const theme = genericHajjTheme({
      buttonColor: null,
      textColor: null,
      backgroundColor: null,
      headerBackgroundColor: null,
    });
    expect(theme['--hajj-page']).toBe('#f3f4f6');
    expect(theme['--hajj-band']).toBe('#000000');
    expect(theme['--hajj-accent']).toBe('#000000');
    expect(theme['--hajj-ink']).toBe('#000000');
    expect(theme['--hajj-band-text']).toBe('#ffffff');
  });

  it('paints a form field with a light header colour and with cream under a dark one', () => {
    const base = { buttonColor: null, textColor: null, backgroundColor: null };
    expect(
      genericHajjTheme({ ...base, headerBackgroundColor: '#fff4e0' })['--hajj-surface-deep'],
    ).toBe('#fff4e0');
    expect(
      genericHajjTheme({ ...base, headerBackgroundColor: '#d4716f' })['--hajj-surface-deep'],
    ).toBe('#F3F1EC');
  });

  it('keeps every text colour readable for any organization colour', () => {
    const colours = ['#000000', '#ffffff', '#d4716f', '#fff4e0', '#1d4ed8', '#f5f5f5', null];
    for (const colour of colours) {
      const theme = genericHajjTheme({
        buttonColor: colour,
        textColor: colour,
        backgroundColor: colour,
        headerBackgroundColor: colour,
      });
      expect(contrastRatio(theme['--hajj-ink'], '#ffffff')).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme['--hajj-band-text'], theme['--hajj-band'])).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrastRatio(theme['--hajj-accent-dark'], '#ffffff')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('reads three-digit hex colours', () => {
    expect(readableTextOn('#000')).toBe('#ffffff');
    expect(readableTextOn('#fff')).toBe('#111111');
    expect(contrastRatio('#000', '#fff')).toBeCloseTo(21, 0);
  });

  it('keeps the Celebrity Hajj button text (dark brand colour) readable on the gold', () => {
    expect(contrastRatio(CHH_COLORS.gold, CHH_COLORS.dark)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CHH_COLORS.gold, CHH_COLORS.white)).toBeLessThan(4.5);
  });
});
