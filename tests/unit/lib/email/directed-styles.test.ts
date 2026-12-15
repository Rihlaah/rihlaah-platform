import { describe, expect, it } from 'vitest';

import { directedStyles, mirrorStyle } from '@/lib/email/directed-styles';
import { DUTCH_EMAIL_LANGUAGE, emailLanguageFor } from '@/lib/email/email-language';

// Card #703: Arabic e-mails mirror the inline styles; Dutch and English keep
// the very same objects.

describe('mirrorStyle', () => {
  it('swaps left and right properties', () => {
    expect(
      mirrorStyle({
        paddingLeft: '16px',
        marginRight: '4px',
        borderLeft: '4px solid #F59E0B',
        borderTopLeftRadius: '8px',
        left: 0,
      }),
    ).toEqual({
      paddingRight: '16px',
      marginLeft: '4px',
      borderRight: '4px solid #F59E0B',
      borderTopRightRadius: '8px',
      right: 0,
    });
  });

  it('swaps the sides of a four-value shorthand', () => {
    expect(mirrorStyle({ padding: '1px 2px 3px 4px', margin: '0 12px 0 0' })).toEqual({
      padding: '1px 4px 3px 2px',
      margin: '0 0 0 12px',
    });
  });

  it('leaves one, two and three value shorthands alone', () => {
    expect(mirrorStyle({ padding: '12px 8px', margin: '0', borderWidth: '1px 2px 3px' })).toEqual({
      padding: '12px 8px',
      margin: '0',
      borderWidth: '1px 2px 3px',
    });
  });

  it('mirrors the corners of a border radius', () => {
    expect(mirrorStyle({ borderRadius: '1px 2px 3px 4px' })).toEqual({
      borderRadius: '2px 1px 4px 3px',
    });
  });

  it('swaps text-align left and right, keeping center and start', () => {
    expect(mirrorStyle({ textAlign: 'left' })).toEqual({ textAlign: 'right' });
    expect(mirrorStyle({ textAlign: 'right' })).toEqual({ textAlign: 'left' });
    expect(mirrorStyle({ textAlign: 'center' })).toEqual({ textAlign: 'center' });
  });

  it('keeps properties without a side', () => {
    expect(mirrorStyle({ color: '#000', fontSize: '16px', borderTop: '1px solid' })).toEqual({
      color: '#000',
      fontSize: '16px',
      borderTop: '1px solid',
    });
  });
});

describe('directedStyles', () => {
  const styles = { box: { paddingLeft: '8px', textAlign: 'left' as const } };

  it('returns the same object for a left-to-right language', async () => {
    expect(directedStyles(styles, DUTCH_EMAIL_LANGUAGE)).toBe(styles);
    expect(directedStyles(styles, await emailLanguageFor('en'))).toBe(styles);
  });

  it('mirrors every style for Arabic and keeps the original untouched', async () => {
    const arabic = await emailLanguageFor('ar');

    expect(directedStyles(styles, arabic)).toEqual({
      box: { paddingRight: '8px', textAlign: 'right' },
    });
    expect(styles.box.paddingLeft).toBe('8px');
    expect(directedStyles(styles, arabic)).toBe(directedStyles(styles, arabic));
  });
});
