'use client';

import { useTranslations } from 'next-intl';

import { useHajjSentence } from '@/components/hajj/shell/HajjCopy';

import type { DocumentUploadFallback } from './useHajjDocumentUpload';

// Card #703: the sentence of a failed send or upload. The server's own sentence is already in the
// language of the request; a failure without one names the sentence the page writes itself. Both
// follow the voice of the page.

interface FailureText {
  message: string;
  fallback?: DocumentUploadFallback;
}

export function useHajjFailureText(): (failure: FailureText) => string {
  const translate = useTranslations('hajj.public.registration.errors');
  const sentence = useHajjSentence();
  return ({ message, fallback }) => sentence(fallback ? translate(fallback) : message);
}
