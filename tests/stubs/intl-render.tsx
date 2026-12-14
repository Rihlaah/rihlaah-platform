import { render, renderHook } from '@testing-library/react';
import { beforeAll } from 'vitest';

import { type EnabledLocale } from '@/lib/i18n/locale-registry';

import { intlWrapper } from './intl-wrapper';

import type { ReactElement } from 'react';

type RenderOptions = Parameters<typeof render>[1];

// Card #703: `render` and `renderHook` that wrap the component in the language provider, for the
// older test files that call them in many places. Call it once at the top of the file:
//   const { render } = intlRenderers('nl');
export function intlRenderers(locale: EnabledLocale = 'nl') {
  let wrapper: Awaited<ReturnType<typeof intlWrapper>>;
  beforeAll(async () => {
    wrapper = await intlWrapper(locale);
  });
  return {
    render: (ui: ReactElement, options?: RenderOptions) => render(ui, { wrapper, ...options }),
    renderHook: <Result, Props>(callback: (props: Props) => Result) =>
      renderHook(callback, { wrapper }),
  };
}
