'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { loadTurnstile } from '@/lib/captcha/turnstile-script';
import { turnstileSiteKey } from '@/lib/captcha/turnstile-site-key';

import type { CaptchaChallenge as CaptchaChallengeState } from '@/hooks/useCaptchaChallenge';
import type { TurnstileApi } from '@/lib/captcha/turnstile-script';

// Card #690: the Cloudflare Turnstile widget (explicit render). Mounted only
// once the backend asked for a captcha, so a correct first sign-in never loads
// Cloudflare's script. Without NEXT_PUBLIC_TURNSTILE_SITE_KEY it renders nothing.

function useTurnstileWidget(captcha: CaptchaChallengeState, container: HTMLDivElement | null) {
  const widgetId = useRef<string | null>(null);
  const api = useRef<TurnstileApi | null>(null);
  const { onToken, onExpired, onLoadFailed } = captcha;
  const resetCount = captcha.state.resetCount;

  useEffect(() => {
    const siteKey = turnstileSiteKey();
    if (!container || !siteKey) {
      return;
    }
    if (widgetId.current !== null && api.current) {
      api.current.reset(widgetId.current);
      return;
    }
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || widgetId.current !== null) {
          return;
        }
        api.current = turnstile;
        widgetId.current = turnstile.render(container, {
          sitekey: siteKey,
          callback: onToken,
          'expired-callback': onExpired,
          'error-callback': onLoadFailed,
          'timeout-callback': onExpired,
        });
      })
      .catch(() => {
        if (!cancelled) {
          onLoadFailed();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [container, resetCount, onToken, onExpired, onLoadFailed]);

  useEffect(
    () => () => {
      if (widgetId.current !== null) {
        api.current?.remove(widgetId.current);
        widgetId.current = null;
      }
    },
    [],
  );
}

function WidgetMount({ captcha }: { captcha: CaptchaChallengeState }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  useTurnstileWidget(captcha, container);
  return <div ref={setContainer} data-testid="turnstile-widget" />;
}

export default function CaptchaChallenge({ captcha }: { captcha: CaptchaChallengeState }) {
  const translate = useTranslations();
  if (!captcha.enabled || !captcha.state.visible) {
    return null;
  }
  return (
    <div className="space-y-3">
      {captcha.noticeKey && (
        <p role="alert" className="text-sm text-red-600">
          {translate(`auth.${captcha.noticeKey}`)}
        </p>
      )}
      <WidgetMount captcha={captcha} />
      {captcha.state.loadFailed && (
        <button
          type="button"
          onClick={captcha.retry}
          className="text-sm font-medium text-yellow-600 hover:text-yellow-700"
        >
          {translate('common.actions.retry')}
        </button>
      )}
    </div>
  );
}
