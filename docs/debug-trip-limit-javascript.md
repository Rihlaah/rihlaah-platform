# Debug: Trip Limit Issue - JavaScript Side

## Stap 1: Voeg extra logging toe aan `lib/database.ts`

Voeg deze logging toe in de `getLimitsForOrganisatie` functie (rond regel 2048-2058):

```typescript
const subscription = data[0];
console.log('Found subscription:', subscription);
console.log('Subscription plans data:', subscription.subscription_plans);
console.log('Subscription plans type:', typeof subscription.subscription_plans);
console.log('Is array?', Array.isArray(subscription.subscription_plans));

const plan =
  Array.isArray(subscription.subscription_plans) && subscription.subscription_plans.length > 0
    ? subscription.subscription_plans[0]
    : (subscription.subscription_plans as any);

console.log('Plan object:', plan);
console.log('plan?.actieve_reizen:', plan?.actieve_reizen);
console.log('plan?.actieve_reizen type:', typeof plan?.actieve_reizen);
console.log('plan?.actieve_reizen || 0:', plan?.actieve_reizen || 0);

const result = {
  maxOrganisatoren: plan?.organisatoren || 0,
  maxActieveReizen: plan?.actieve_reizen || 0,
};

console.log('Returning limits:', result);
return result;
```

## Stap 2: Voeg logging toe aan `app/api/trips/route.ts`

Voeg deze logging toe in de POST handler (rond regel 100-105):

```typescript
const activeTripsCount = await tripService.getActiveTripsCount(organisatieId)
console.log('[api/trips] Active trips count:', activeTripsCount)

const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId)
console.log('[api/trips] Limits from subscription:', limits)
console.log('[api/trips] maxActieveReizen:', limits?.maxActieveReizen)
console.log('[api/trips] Comparison:', {
  activeTripsCount,
  maxActieveReizen: limits?.maxActieveReizen,
  isUnlimited: limits?.maxActieveReizen === -1,
  shouldBlock: limits?.maxActieveReizen !== -1 && activeTripsCount >= (limits?.maxActieveReizen || 0)
})

if (limits) {
  // If maxActieveReizen is -1, it means unlimited
  if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
    console.log('[api/trips] BLOCKING: Trip limit reached')
    return NextResponse.json(...)
  }
} else {
  console.log('[api/trips] BLOCKING: No active subscription found')
  return NextResponse.json(...)
}
```

## Stap 3: Test opnieuw

1. Voer eerst `debug-trip-limit-issue.sql` uit in Supabase SQL Editor
2. Voeg de logging toe aan de code
3. Probeer opnieuw een trip aan te maken
4. Check de console logs in de browser en server logs

## Stap 4: Analyseer de resultaten

- **SQL query resultaten**: Kijk of de join correct werkt en of `actieve_reizen` de waarde `3` heeft
- **JavaScript logs**: Kijk wat de waarde van `plan?.actieve_reizen` is voordat de fallback wordt toegepast
- **Vergelijk**: Zijn de SQL resultaten consistent met wat JavaScript ontvangt?
