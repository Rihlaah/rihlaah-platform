# Analyse: "Payment creation failed - No payment ID returned" Error

## Probleem Beschrijving

**Symptoom**:

- Na het aanmaken van een betaling via de boeking-detail-pagina wordt de error "Payment creation failed - No payment ID returned" getoond
- **MAAR**: De betaling wordt wel correct opgeslagen in de database (`booking_payments` tabel)
- **EN**: De betaling wordt correct getoond op de pagina na refresh

**Conclusie**: De functionaliteit werkt, maar de error handling in de Edge Function is te strikt.

---

## Root Cause Analyse

### Flow van de Betaling

1. **Frontend** (`app/dashboard/organisator/boekingen/[id]/page.tsx`):
   - Gebruiker klikt op "+Betaling" knop
   - Vult bedrag, omschrijving en betaalwijze in
   - Klikt op "Aanmaken"
   - `handleAddPayment()` functie wordt aangeroepen (regel 296)

2. **API Call** (regel 331-344):

   ```typescript
   const response = await fetch(`${cleanUrl}/functions/v1/organizer-payment-create`, {
     method: 'POST',
     headers: {
       Authorization: `Bearer ${session.access_token}`,
       'Content-Type': 'application/json',
     },
     body: JSON.stringify({
       booking_id: bookingDetail.booking.id,
       amount: amount,
       description: paymentDescription,
       provider: paymentProvider,
       payment_type: paymentType,
     }),
   });
   ```

3. **Edge Function** (`supabase/functions/organizer-payment-create/index.ts`):
   - Valideert input
   - Roept RPC functie `rpc_create_organizer_payment` aan (regel 192-202)
   - **PROBLEEM**: Checkt of `paymentResult[0]?.id` of `paymentResult[0]?.payment_id` bestaat (regel 231)

4. **RPC Functie** (`rpc_create_organizer_payment`):
   - **STATUS**: Deze functie bestaat waarschijnlijk NIET in de database, of heeft een andere return structuur
   - **VERWACHT**: Retourneert een array met objecten die `id` of `payment_id` bevatten
   - **WERKELIJK**: Retourneert mogelijk een andere structuur (bijvoorbeeld alleen `payment_id` zonder `id`, of een scalar waarde)

---

## Code Analyse

### Edge Function Check (regel 221-240)

```typescript
if (!paymentResult || paymentResult.length === 0) {
  return new Response(
    JSON.stringify({ error: { message: 'Payment creation failed - No result returned' } }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    },
  );
}

const paymentId = paymentResult[0]?.id || paymentResult[0]?.payment_id;

if (!paymentId) {
  return new Response(
    JSON.stringify({ error: { message: 'Payment creation failed - No payment ID returned' } }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    },
  );
}
```

**Probleem**:

- De Edge Function verwacht dat `paymentResult` een array is met minimaal 1 element
- Het eerste element moet een `id` of `payment_id` property hebben
- Als de RPC functie een andere structuur teruggeeft, faalt deze check

### Mogelijke Oorzaken

1. **RPC Functie bestaat niet**:
   - De functie `rpc_create_organizer_payment` is mogelijk nooit aangemaakt
   - Supabase RPC calls kunnen soms slagen zonder error als de functie niet bestaat (afhankelijk van configuratie)

2. **RPC Functie heeft andere return structuur**:
   - Retourneert mogelijk alleen `payment_id` zonder `id`
   - Retourneert mogelijk een scalar UUID in plaats van een array
   - Retourneert mogelijk een object met andere kolom namen

3. **RPC Functie gebruikt RETURNING maar geeft niet de juiste kolom terug**:
   - Mogelijk gebruikt de functie `RETURNING id INTO v_payment_id` maar retourneert alleen `v_payment_id` als scalar
   - Of gebruikt `RETURN QUERY SELECT ...` maar selecteert niet de `id` kolom

---

## Waarom Werkt de Betaling Toch?

**Mogelijke Verklaring**:

1. **De RPC functie voert de INSERT uit**:
   - De INSERT statement in de RPC functie wordt succesvol uitgevoerd
   - De betaling wordt opgeslagen in `booking_payments`
   - Maar de RETURN statement geeft niet de verwachte structuur terug

2. **Transaction wordt gecommit**:
   - Zelfs als de return structuur niet klopt, wordt de transaction gecommit
   - De data is al opgeslagen voordat de error check plaatsvindt

3. **Frontend laadt data opnieuw**:
   - Na de error wordt de modal gesloten
   - De pagina laadt de booking details opnieuw via `loadBookingDetail()`
   - De nieuwe betaling wordt opgehaald uit de database en getoond

---

## Oplossing

### Optie 1: RPC Functie Aanmaken/Updaten

Als de RPC functie niet bestaat of een verkeerde return structuur heeft, moet deze worden aangemaakt of geüpdatet:

```sql
CREATE OR REPLACE FUNCTION public.rpc_create_organizer_payment(
    p_booking_id UUID,
    p_amount NUMERIC,
    p_payment_type TEXT,
    p_payment_provider TEXT,
    p_stripe_status TEXT,
    p_description TEXT DEFAULT NULL
)
RETURNS TABLE (
    id UUID,
    payment_id UUID  -- Alias voor id voor backward compatibility
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_payment_id UUID;
BEGIN
    INSERT INTO public.booking_payments (
        booking_id,
        amount,
        currency,
        payment_type,
        payment_provider,
        stripe_status,
        description
    ) VALUES (
        p_booking_id,
        p_amount,
        'EUR',
        p_payment_type,
        p_payment_provider,
        p_stripe_status,
        p_description
    ) RETURNING id INTO v_payment_id;

    -- Return both id and payment_id for compatibility
    RETURN QUERY
    SELECT v_payment_id AS id, v_payment_id AS payment_id;
END;
$$;
```

### Optie 2: Edge Function Aanpassen

Als de RPC functie een andere structuur teruggeeft, pas de Edge Function aan om flexibeler te zijn:

```typescript
// Check verschillende mogelijke return structuren
let paymentId: string | undefined;

if (Array.isArray(paymentResult) && paymentResult.length > 0) {
  // Array met object
  paymentId = paymentResult[0]?.id || paymentResult[0]?.payment_id;
} else if (typeof paymentResult === 'object' && paymentResult !== null) {
  // Direct object (niet in array)
  paymentId = (paymentResult as any).id || (paymentResult as any).payment_id;
} else if (typeof paymentResult === 'string') {
  // Direct UUID string
  paymentId = paymentResult;
}

if (!paymentId) {
  // Log de werkelijke structuur voor debugging
  console.error(
    '[organizer-payment-create] Unexpected RPC return structure:',
    JSON.stringify(paymentResult),
  );
  return new Response(
    JSON.stringify({ error: { message: 'Payment creation failed - No payment ID returned' } }),
    {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    },
  );
}
```

### Optie 3: Error Handling Verbeteren

Als de betaling wel wordt aangemaakt, maar de return structuur niet klopt, kunnen we de error negeren en de betaling opnieuw ophalen:

```typescript
// Als paymentId niet gevonden wordt, maar er geen RPC error was
// Probeer de payment opnieuw op te halen via een query
if (!paymentId && !rpcError) {
  console.warn('[organizer-payment-create] Payment ID not in return, querying database...');

  // Query de laatste payment voor deze booking
  const { data: lastPayment, error: queryError } = await supabase
    .from('booking_payments')
    .select('id')
    .eq('booking_id', booking_id)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (!queryError && lastPayment) {
    paymentId = lastPayment.id;
    console.log('[organizer-payment-create] Found payment ID via query:', paymentId);
  }
}
```

---

## Aanbevolen Oplossing

**Combinatie van Optie 1 en Optie 3**:

1. **Maak/update de RPC functie** om de juiste return structuur te hebben
2. **Voeg fallback logica toe** in de Edge Function om de payment ID op te halen als de return structuur niet klopt
3. **Log de werkelijke return structuur** voor debugging

Dit zorgt ervoor dat:

- ✅ De error wordt opgelost
- ✅ De functionaliteit blijft werken (backward compatible)
- ✅ We kunnen debuggen als er nog problemen zijn

---

## Debug Stappen

1. **Check of RPC functie bestaat**:

   ```sql
   SELECT proname, pg_get_function_arguments(oid) AS arguments, pg_get_function_result(oid) AS return_type
   FROM pg_proc
   WHERE proname = 'rpc_create_organizer_payment';
   ```

2. **Test RPC functie direct**:

   ```sql
   SELECT * FROM rpc_create_organizer_payment(
     'booking-uuid'::UUID,
     100.00::NUMERIC,
     'remainder'::TEXT,
     'cash'::TEXT,
     'paid'::TEXT,
     'Test payment'::TEXT
   );
   ```

3. **Check Edge Function logs**:
   - Ga naar Supabase Dashboard → Edge Functions → organizer-payment-create → Logs
   - Zoek naar de werkelijke return structuur van de RPC call

4. **Check database**:
   ```sql
   SELECT id, booking_id, amount, payment_type, payment_provider, created_at
   FROM booking_payments
   WHERE booking_id = 'booking-uuid'
   ORDER BY created_at DESC
   LIMIT 1;
   ```

---

## Conclusie

De error "Payment creation failed - No payment ID returned" wordt getoond omdat:

1. De RPC functie `rpc_create_organizer_payment` waarschijnlijk niet bestaat of een andere return structuur heeft
2. De Edge Function verwacht een specifieke structuur (`paymentResult[0]?.id` of `paymentResult[0]?.payment_id`)
3. De betaling wordt wel aangemaakt omdat de INSERT statement in de RPC functie wordt uitgevoerd
4. De error wordt getoond, maar de functionaliteit werkt omdat de pagina de data opnieuw ophaalt

**Oplossing**: Maak de RPC functie aan met de juiste return structuur, of pas de Edge Function aan om flexibeler om te gaan met verschillende return structuren.
