import { type EnabledLocale, FALLBACK_LOCALE } from '@/lib/i18n/locale-registry';

import { MESSAGE_NAMESPACES, type MessageNamespace } from './namespaces';

// Card #703: the catalog of one language = its namespace files merged into one
// object, laid over the English catalog. A key the language lacks therefore
// shows the English text, never the raw key.

export type MessageTree = { [key: string]: string | MessageTree };

async function loadNamespace(
  locale: EnabledLocale,
  namespace: MessageNamespace,
): Promise<MessageTree> {
  try {
    const catalog = await import(`./${locale}/${namespace}.json`);
    return catalog.default as MessageTree;
  } catch {
    console.error('[i18n] message catalog missing:', `${locale}/${namespace}`);
    return {};
  }
}

async function loadCatalog(locale: EnabledLocale): Promise<MessageTree> {
  const trees = await Promise.all(
    MESSAGE_NAMESPACES.map((namespace) => loadNamespace(locale, namespace)),
  );
  return Object.fromEntries(
    MESSAGE_NAMESPACES.map((namespace, index) => [namespace, trees[index]]),
  );
}

function isTree(value: string | MessageTree | undefined): value is MessageTree {
  return typeof value === 'object' && value !== null;
}

/** `overlay` wins key by key; keys only `base` has are kept. */
export function mergeMessages(base: MessageTree, overlay: MessageTree): MessageTree {
  const merged: MessageTree = { ...base };
  for (const [key, value] of Object.entries(overlay)) {
    const baseValue = merged[key];
    merged[key] = isTree(baseValue) && isTree(value) ? mergeMessages(baseValue, value) : value;
  }
  return merged;
}

export async function loadMessages(locale: EnabledLocale): Promise<MessageTree> {
  const fallback = await loadCatalog(FALLBACK_LOCALE);
  if (locale === FALLBACK_LOCALE) {
    return fallback;
  }
  return mergeMessages(fallback, await loadCatalog(locale));
}
