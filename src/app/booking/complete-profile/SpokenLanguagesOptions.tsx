'use client';

import { createContext, useContext } from 'react';

import { SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';

const SpokenLanguagesOptionsContext = createContext<readonly string[]>(SPOKEN_LANGUAGE_CODES);

/** Card #735: the languages the link's trip offers (completion view). */
export function SpokenLanguagesOptionsProvider({
  options,
  children,
}: {
  options: readonly string[];
  children: React.ReactNode;
}) {
  return (
    <SpokenLanguagesOptionsContext.Provider value={options}>
      {children}
    </SpokenLanguagesOptionsContext.Provider>
  );
}

export function useSpokenLanguageOptions(): readonly string[] {
  return useContext(SpokenLanguagesOptionsContext);
}
