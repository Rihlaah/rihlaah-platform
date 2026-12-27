'use client';

import { useTranslations } from 'next-intl';

import type { DocumentUploadFallback } from './useHajjDocumentUpload';

// Card #703: the sentence of a failed send or upload. The server's own sentence is already in the
// language of the request; a failure without one names the sentence the page writes itself.

interface FailureText {
  message: string;
  fallback?: DocumentUploadFallback;
}

export function useHajjFailureText(): (failure: FailureText) => string {
  const translate = useTranslations('hajj.public.registration.errors');
  return ({ message, fallback }) => (fallback ? translate(fallback) : message);
}
