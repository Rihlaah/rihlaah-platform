'use client';

import { useTranslations } from 'next-intl';

import { describePhotoResult } from '@/lib/hajj-photo/describe-photo-result';
import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { NUSUK_PASFOTO_RULES, NUSUK_PASSPORT_RULES } from '@/lib/hajj-photo/nusuk-photo-rules';
import {
  MUTED,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  WARNING_BOX,
} from '@/lib/hajj-photo/photo-tool-classes';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

import PhotoRuleChecklist from './PhotoRuleChecklist';

import type { NusukPhotoResult } from '@/lib/hajj-photo/build-nusuk-result';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

interface PhotoReviewStepProps {
  kind: NusukPhotoKind;
  result: NusukPhotoResult;
  fileName: string;
  showDownload: boolean;
  isUsing: boolean;
  onUse?: () => void;
  onBack: () => void;
  onStartOver: () => void;
}

function rulesPassed(kind: NusukPhotoKind, result: NusukPhotoResult): boolean[] {
  const { file, width, height } = result;
  if (kind === 'pasfoto') {
    const exact = width === NUSUK_PASFOTO_RULES.width && height === NUSUK_PASFOTO_RULES.height;
    return [
      exact,
      file.type === NUSUK_PASFOTO_RULES.mimeType,
      file.size <= NUSUK_PASFOTO_RULES.maxBytes,
    ];
  }
  return [
    Math.max(width, height) <= NUSUK_PASSPORT_RULES.maxLongSide,
    file.type === NUSUK_PASSPORT_RULES.mimeType,
    file.size <= NUSUK_PASSPORT_RULES.maxBytes,
  ];
}

interface PhotoReviewActionsProps extends Omit<PhotoReviewStepProps, 'result'> {
  previewUrl: string;
}

function PhotoReviewActions({
  fileName,
  previewUrl,
  showDownload,
  isUsing,
  onUse,
  onBack,
  onStartOver,
}: PhotoReviewActionsProps) {
  const copy = useHajjCopy();
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {onUse && (
        <button type="button" className={PRIMARY_BUTTON} disabled={isUsing} onClick={onUse}>
          {isUsing ? copy('photo.busy') : copy('photo.review.use')}
        </button>
      )}
      {showDownload && (
        <a
          href={previewUrl}
          download={fileName}
          className={onUse ? SECONDARY_BUTTON : PRIMARY_BUTTON}
        >
          {copy('photo.review.download')}
        </a>
      )}
      <button type="button" className={SECONDARY_BUTTON} onClick={onBack}>
        {copy('photo.review.recrop')}
      </button>
      <button type="button" className={SECONDARY_BUTTON} onClick={onStartOver}>
        {copy('photo.chooseOther')}
      </button>
    </div>
  );
}

function usePhotoSummary(kind: NusukPhotoKind, result: NusukPhotoResult): string {
  const translate = useTranslations('hajj.public');
  const locale = useAppLocale();
  return describePhotoResult(
    kind,
    { width: result.width, height: result.height, bytes: result.file.size },
    { locale, translate },
  );
}

export default function PhotoReviewStep({
  kind,
  result,
  fileName,
  showDownload,
  isUsing,
  onUse,
  onBack,
  onStartOver,
}: PhotoReviewStepProps) {
  const copy = useHajjCopy();
  const translate = useTranslations('hajj.public');
  const locale = useAppLocale();
  const summary = usePhotoSummary(kind, result);
  return (
    <div className="flex flex-col items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img
        src={result.previewUrl}
        alt={copy(kind === 'pasfoto' ? 'photo.review.altPasfoto' : 'photo.review.altPassport')}
        className="max-h-[420px] max-w-full rounded-md border border-[color:var(--hajj-line,#d1d5db)] bg-white"
        data-testid={`photo-result-${kind}`}
      />
      <p className="font-medium text-[color:var(--hajj-ink,#1f2937)]" data-testid="photo-summary">
        {summary}
      </p>
      <PhotoRuleChecklist kind={kind} passed={rulesPassed(kind, result)} />
      {result.backgroundWarning && (
        <p role="status" className={WARNING_BOX} data-testid="background-warning">
          {translateNusukMessage(result.backgroundWarning, translate)}
        </p>
      )}
      <PhotoReviewActions
        kind={kind}
        fileName={fileName}
        previewUrl={result.previewUrl}
        showDownload={showDownload}
        isUsing={isUsing}
        onUse={onUse}
        onBack={onBack}
        onStartOver={onStartOver}
      />
      <p className={`text-xs ${MUTED}`}>
        {copy('photo.review.fileName', { fileName: isolateLeftToRight(fileName, locale) })}
      </p>
    </div>
  );
}
