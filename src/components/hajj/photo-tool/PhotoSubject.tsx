'use client';

import { createContext, useContext } from 'react';

import { photoCopyKeyFor, type PhotoSubject } from '@/lib/hajj-photo/photo-subject-copy';
import { type HajjCopy, useHajjCopy } from '@/components/hajj/shell/HajjCopy';

const PhotoSubjectContext = createContext<PhotoSubject>('self');

/** Around a photo of a co-traveller; without it the tool speaks to the reader. */
export const PhotoSubjectProvider = PhotoSubjectContext.Provider;

export function usePhotoSubject(): PhotoSubject {
  return useContext(PhotoSubjectContext);
}

/** The texts of the photo tool, about the person whose photo it makes. */
export function usePhotoCopy(): HajjCopy {
  const copy = useHajjCopy();
  const subject = usePhotoSubject();
  return (key, values) => copy(photoCopyKeyFor(subject, key), values);
}
