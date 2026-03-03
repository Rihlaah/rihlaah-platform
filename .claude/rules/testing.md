---
paths:
  - '**/__tests__/**'
  - '**/*.test.ts'
  - '**/*.test.tsx'
  - 'e2e/**'
---

# Testing Patterns

## Vitest (Unit/Component)

Location: Co-locate in `__tests__/` folders next to the code being tested.

**Selector priority (React Testing Library):**

1. `getByRole` with accessible name (best)
2. `getByLabelText`
3. `getByPlaceholderText`
4. `getByText`
5. `getByTestId` (last resort)

**Test structure:**

```typescript
describe('BookingService', () => {
  it('should calculate total with extras', () => {
    // Arrange - Act - Assert
  });
});
```

## Playwright (E2E)

Location: `e2e/` directory

**Selectors:**

```typescript
page.getByRole('button', { name: 'Boeken' });
page.getByRole('textbox', { name: 'Email' });
page.getByRole('dialog', { name: 'Bevestig annulering' });
```

**Waiting:**

```typescript
await page.waitForURL('**/dashboard');
await page.getByText('Laden...').waitFor({ state: 'hidden' });
```

**Assertions:**

```typescript
await expect(page.getByRole('alert')).toBeVisible();
await expect(page.getByRole('heading')).toHaveText('Boekingen');
```
