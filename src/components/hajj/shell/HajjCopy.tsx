'use client';

import { createContext, useContext } from 'react';

import type { ReactNode } from 'react';

const InformalCopyContext = createContext(false);

// Shared form/guide controls keep the same voice as the season's editorial copy.
export function HajjCopyProvider({
  informal,
  children,
}: {
  informal: boolean;
  children: ReactNode;
}) {
  return <InformalCopyContext value={informal}>{children}</InformalCopyContext>;
}

export function useHajjCopy() {
  const informal = useContext(InformalCopyContext);
  return (formalText: string, informalText: string) => (informal ? informalText : formalText);
}

export function HajjText({ formal, informal }: { formal: string; informal: string }) {
  const copy = useHajjCopy();
  return copy(formal, informal);
}
