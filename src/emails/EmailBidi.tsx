import * as React from 'react';

import { type EmailLanguage, isRightToLeft } from '@/lib/email/email-language';

// Card #703: bidirectional text in e-mails. Mail clients drop most attributes
// of <html>, and `unicode-bidi` support is weak, so Arabic mails use
// attributes: `dir="rtl"` on the tables and `dir="ltr"` spans around values
// that stay left-to-right. A left-to-right language gets the plain value, so
// Dutch and English HTML are unchanged.

/** An address, phone, code or amount that keeps its left-to-right order. */
export const LeftToRight = ({ children }: { children: React.ReactNode }) => (
  <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
    {children}
  </span>
);

/** `value` kept left-to-right inside Arabic text; unchanged in other languages. */
export function ltr(language: EmailLanguage, value: React.ReactNode): React.ReactNode {
  return isRightToLeft(language) ? <LeftToRight>{value}</LeftToRight> : value;
}

/** A name or date that reads in its own direction without disturbing the text around it. */
export function isolated(language: EmailLanguage, value: React.ReactNode): React.ReactNode {
  return isRightToLeft(language) ? <bdi>{value}</bdi> : value;
}

/** The `dir` attribute for a table or block: only Arabic sets it. */
export function directionAttributes(language: EmailLanguage): { dir?: 'rtl' } {
  return isRightToLeft(language) ? { dir: 'rtl' } : {};
}

type RichTag = (chunks: React.ReactNode) => React.ReactNode;

/**
 * The tags the e-mail messages use. Every rich message gets all of them, so a
 * catalog can use any tag in any language:
 * <strong> bold, <code> a bold booking number or code kept left-to-right,
 * <name> a bold name (person, trip, hotel) that reads in its own direction,
 * <ltr> a value kept left-to-right, <bidi> a name or date that reads in its
 * own direction.
 */
export function richTagsFor(language: EmailLanguage): Record<string, RichTag> {
  return {
    strong: (chunks) => <strong>{chunks}</strong>,
    code: (chunks) => <strong>{ltr(language, chunks)}</strong>,
    name: (chunks) => <strong>{isolated(language, chunks)}</strong>,
    ltr: (chunks) => ltr(language, chunks),
    bidi: (chunks) => isolated(language, chunks),
  };
}
