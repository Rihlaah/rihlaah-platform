/* eslint-disable no-magic-numbers -- test fixtures use literal step numbers */
import { describe, expect, it } from 'vitest';

import {
  normalizeWhatsappNumber,
  splitChips,
  stepHelpMessage,
  whatsappLink,
} from '@/lib/services/hajj/hajj-step-text';

describe('splitChips', () => {
  it('splits text around chips', () => {
    expect(splitChips('Kies [[Start Registration]] nu')).toEqual([
      { kind: 'text', value: 'Kies ' },
      { kind: 'chip', value: 'Start Registration' },
      { kind: 'text', value: ' nu' },
    ]);
  });

  it('handles text without chips and chips at the edges', () => {
    expect(splitChips('Gewoon tekst')).toEqual([{ kind: 'text', value: 'Gewoon tekst' }]);
    expect(splitChips('[[A]][[B]]')).toEqual([
      { kind: 'chip', value: 'A' },
      { kind: 'chip', value: 'B' },
    ]);
  });
});

describe('whatsapp links', () => {
  it('keeps digits and drops a 00 prefix', () => {
    expect(normalizeWhatsappNumber('+31 6 1234 5678')).toBe('31612345678');
    expect(normalizeWhatsappNumber('0031612345678')).toBe('31612345678');
    expect(normalizeWhatsappNumber('  ')).toBeNull();
    expect(normalizeWhatsappNumber(null)).toBeNull();
  });

  it('is null without a number, so the element is hidden', () => {
    expect(whatsappLink(null)).toBeNull();
    expect(whatsappLink('')).toBeNull();
  });

  it('prefills the help message', () => {
    const link = whatsappLink('+31612345678', stepHelpMessage(4, 'Paspoort en pasfoto'));
    expect(link).toBe(
      `https://wa.me/31612345678?text=${encodeURIComponent('Salaam, ik loop vast bij stap 4 van de Hadj-inschrijving: «Paspoort en pasfoto».')}`,
    );
  });
});
