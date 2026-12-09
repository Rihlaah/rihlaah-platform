'use client';

import { describePhotoResult } from '@/lib/hajj-photo/describe-photo-result';
import { NUSUK_PASFOTO_RULES, NUSUK_PASSPORT_RULES } from '@/lib/hajj-photo/nusuk-photo-rules';
import {
  MUTED,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  WARNING_BOX,
} from '@/lib/hajj-photo/photo-tool-classes';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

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
  return (
    <div className="flex flex-wrap justify-center gap-3">
      {onUse && (
        <button type="button" className={PRIMARY_BUTTON} disabled={isUsing} onClick={onUse}>
          {isUsing ? 'Bezig…' : 'Deze foto gebruiken'}
        </button>
      )}
      {showDownload && (
        <a
          href={previewUrl}
          download={fileName}
          className={onUse ? SECONDARY_BUTTON : PRIMARY_BUTTON}
        >
          Opslaan op mijn apparaat
        </a>
      )}
      <button type="button" className={SECONDARY_BUTTON} onClick={onBack}>
        Opnieuw bijsnijden
      </button>
      <button type="button" className={SECONDARY_BUTTON} onClick={onStartOver}>
        Andere foto kiezen
      </button>
    </div>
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
  const imageLabel = kind === 'pasfoto' ? 'pasfoto' : 'paspoortfoto';
  const summary = describePhotoResult(kind, {
    width: result.width,
    height: result.height,
    bytes: result.file.size,
  });
  return (
    <div className="flex flex-col items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
      <img
        src={result.previewUrl}
        alt={copy(`Uw ${imageLabel}`, `Je ${imageLabel}`)}
        className="max-h-[420px] max-w-full rounded-md border border-[color:var(--hajj-line,#d1d5db)] bg-white"
        data-testid={`photo-result-${kind}`}
      />
      <p className="font-medium text-[color:var(--hajj-ink,#1f2937)]" data-testid="photo-summary">
        {summary}
      </p>
      <PhotoRuleChecklist kind={kind} passed={rulesPassed(kind, result)} />
      {result.backgroundWarning && (
        <p role="status" className={WARNING_BOX} data-testid="background-warning">
          {result.backgroundWarning}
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
      <p className={`text-xs ${MUTED}`}>Bestand: {fileName}</p>
    </div>
  );
}
