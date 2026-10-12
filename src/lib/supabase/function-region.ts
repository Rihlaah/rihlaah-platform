import type { FunctionRegion } from '@supabase/supabase-js';

export const SUPABASE_FUNCTION_REGION = 'eu-central-1' as const;

/** Value for `supabase.functions.invoke(name, { region })`. */
export const SUPABASE_FUNCTION_INVOKE_REGION = SUPABASE_FUNCTION_REGION as FunctionRegion;

const FORCE_REGION_QUERY_PARAM = 'forceFunctionRegion';

/** Pins an absolute edge-function URL to the Frankfurt function region. */
export function withFunctionRegion(url: string): string {
  const parsedUrl = new URL(url);
  if (parsedUrl.searchParams.has(FORCE_REGION_QUERY_PARAM)) {
    return url;
  }
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}${FORCE_REGION_QUERY_PARAM}=${SUPABASE_FUNCTION_REGION}`;
}
