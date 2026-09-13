# Fix: Discount Code Statistics Update

## ⚠️ KRITIEK: Protocol voor Database Wijzigingen

**BELANGRIJK:** Deze fix vereist eerst verificatie van de huidige functie definitie voordat de migratie kan worden uitgevoerd.

---

## Probleem Analyse

### 1. Dashboard Data Ophaling

**Locatie:** `app/dashboard/organisator/boekingen/kortingscodes/page.tsx`

**Hoe data wordt opgehaald:**

- Regel 66: Roept `getDiscountCodes(user.organisatie_id)` aan
- Regel 96-111: `getDiscountCodes` haalt data op uit `discount_codes` tabel met `SELECT *`
- **Conclusie:** Gebruikt **teller-kolom** `used_count` (niet live COUNT)

**Hoe statistieken worden weergegeven:**

- Regel 329: `{code.used_count} keer gebruikt` - Direct uit database kolom
- Regel 182-191: `calculateTotalSaved()` berekent `used_count * perUse` (benadering voor fixed discounts)
- **Conclusie:** Dashboard is afhankelijk van `used_count` teller-kolom

### 2. Database Schema

**Tabel:** `discount_codes`

- Kolom: `used_count` (INTEGER, NOT NULL, DEFAULT 0)
- **Geen** `total_saved` of `total_amount_saved` kolom
- Het "bespaard" bedrag wordt berekend op basis van `used_count * value` (benadering)

### 3. RPC Functie Analyse

**Locatie:** `supabase/migrations/20251219_fix_booking_status_and_deposit_logic.sql`

**Huidige Status (volgens laatste bekende migratie):**

- ❌ Accepteert **GEEN** `p_discount_code_id` en `p_discount_amount` parameters
- ❌ INSERT statement bevat **GEEN** `discount_code_id` en `discount_amount` kolommen
- ❌ **GEEN** logica om `discount_codes.used_count` te updaten

**Gevolg:**

- Boekingen met kortingscodes worden wel aangemaakt met discount velden (als de database al geüpdatet is)
- Maar `used_count` wordt **NIET** verhoogd
- Dashboard toont daarom altijd "0 keer gebruikt"

---

## ⚠️ VERPLICHTE STAPPEN VOOR IMPLEMENTATIE

### STAP 1: Haal Huidige Functie Definitie Op

Voer dit uit in je database:

```sql
-- Haal de volledige functie definitie op
SELECT pg_get_functiondef(oid)
FROM pg_proc
WHERE proname = 'rpc_create_booking_with_pilgrims';
```

**Kopieer de volledige output** en deel deze met mij.

### STAP 2: Analyse van Bestaande Logica

Ik zal dan analyseren:

- Welke parameters de functie al accepteert
- Welke logica er al in zit (constraints, validaties, loops)
- Waar precies de discount update logica moet worden toegevoegd
- Of er al `p_travelers` of andere parameters zijn die ik gemist heb

### STAP 3: Chirurgische Update

In plaats van de hele functie te herschrijven, zal ik:

- Alleen de parameter signature uitbreiden
- Alleen de INSERT statement aanpassen
- Alleen de discount update logica toevoegen (na de INSERT, voor de RETURN)
- **GEEN** bestaande logica wijzigen

### STAP 4: Verificatie

Na de update:

- Test met een nieuwe boeking met kortingscode
- Verifieer dat `used_count` wordt verhoogd
- Verifieer dat bestaande functionaliteit nog werkt

---

## Gewenste Wijzigingen (Conceptueel)

### 1. Parameter Signature Uitbreiden

```sql
-- Toevoegen aan bestaande parameters:
p_discount_code_id UUID DEFAULT NULL,
p_discount_amount NUMERIC DEFAULT NULL
```

### 2. INSERT Statement Uitbreiden

```sql
-- Toevoegen aan bestaande INSERT:
discount_code_id,
discount_amount,
```

### 3. Discount Statistics Update (NIEUWE LOGICA)

```sql
-- Toevoegen NA de INSERT, VOOR de RETURN:
-- Step 4.5: Update discount code statistics if discount code was used
IF p_discount_code_id IS NOT NULL THEN
    UPDATE public.discount_codes
    SET
        used_count = used_count + 1,
        updated_at = now()
    WHERE id = p_discount_code_id
      AND organisatie_id = p_organisation_id;
END IF;
```

---

## Status

- ✅ Probleem geïdentificeerd
- ✅ Analyse voltooid
- ⏳ **WACHT OP:** Huidige functie definitie van gebruiker
- ⏳ Migratie aanpassen op basis van echte definitie
- ⏳ Testen en verifiëren

---

## Belangrijke Notities

- **NOOIT** de hele functie herschrijven zonder de huidige definitie te kennen
- **ALTIJD** eerst de huidige code analyseren
- **ALLEEN** de benodigde wijzigingen toevoegen (chirurgische ingreep)
- **VERIFIEER** dat bestaande functionaliteit intact blijft
