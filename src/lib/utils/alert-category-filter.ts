// Pure category-filtering helpers for the organizer "meldingen" (alerts)
// page. Extracted out of the page component so the URL-parameter → filter
// mapping (TC-NOTIF-05) is unit-testable without mounting the full,
// heavily-wired client page.

export type AlertCategory = 'Financieel' | 'Operationeel' | 'Documentatie' | 'PaymentFailed';

export const VALID_CATEGORIES: AlertCategory[] = [
  'Financieel',
  'Operationeel',
  'Documentatie',
  'PaymentFailed',
];

export const CATEGORY_DB_MAP: Record<string, string> = {
  Financieel: 'financial',
  Operationeel: 'operational',
  Documentatie: 'documentation',
  PaymentFailed: 'payment_failed',
};

export function normalizeCategory(rawCategory: string): AlertCategory {
  if (rawCategory === 'payment_failed') {
    return 'PaymentFailed';
  }
  const capitalized = rawCategory.charAt(0).toUpperCase() + rawCategory.slice(1).toLowerCase();
  return capitalized as AlertCategory;
}

export function matchesSelectedCategories(
  alert: { category: AlertCategory },
  selectedCategories: AlertCategory[],
): boolean {
  if (selectedCategories.length === 0) {
    return true;
  }
  const alertDbCategory = CATEGORY_DB_MAP[alert.category] ?? alert.category.toLowerCase();
  return selectedCategories.some((selected) => {
    const selectedDb = CATEGORY_DB_MAP[selected] ?? selected.toLowerCase();
    return selectedDb === alertDbCategory;
  });
}
