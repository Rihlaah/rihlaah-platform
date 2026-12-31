/* eslint-disable no-magic-numbers -- the tests use literal numbers */
import { describe, expect, it } from 'vitest';

import {
  nationalityOptions,
  nationalityWord,
} from '@/lib/services/hajj-package/page/package-nationalities';

describe('the nationalities as words', () => {
  it('sends the code and shows the word, the common ones first', () => {
    const options = nationalityOptions('');

    expect(options.slice(0, 3)).toEqual([
      { value: 'NL', label: 'Nederlandse' },
      { value: 'BE', label: 'Belgische' },
      { value: 'DE', label: 'Duitse' },
    ]);
    expect(options[7]?.label).toBe('Afghaanse');
  });

  it('keeps a stored code that is not in the list', () => {
    expect(nationalityOptions('ZZ').at(-1)).toEqual({ value: 'ZZ', label: 'ZZ' });
    expect(nationalityWord('MA')).toBe('Marokkaanse');
    expect(nationalityWord('ZZ')).toBe('ZZ');
  });
});
