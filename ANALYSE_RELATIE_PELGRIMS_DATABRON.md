# Analyse: Databron "Relatie tot andere pelgrims"

**Datum:** 18 december 2025  
**Status:** Analyse voltooid

---

## Context

De gebruiker meldt dat de sectie "Relatie tot andere pelgrims" leeg is nadat een boeking is geannuleerd.
We weten dat bij annulering de records uit de tabel `trip_pilgrims` worden verwijderd (STEP 7.6 in `cancel-booking`), maar dat `booking_pilgrims` en `bookings` blijven bestaan.

---

## 1. Locatie van de Code

| Component         | Bestand                                                   | Regels    |
| ----------------- | --------------------------------------------------------- | --------- |
| **UI Sectie**     | `app/dashboard/organisator/pelgrims/[id]/page.tsx`        | 1384-1456 |
| **Data Fetching** | `lib/database.ts` → `pilgrimService.getRelatedPilgrims()` | 4183-4280 |

---

## 2. Query Logica (Twee-staps proces)

### Stap 1: Haal booking_numbers van huidige pelgrim

```typescript
// lib/database.ts - regel 4187-4198
const { data: pilgrimBookings, error: bookingsError } = await supabase
  .from('trip_pilgrims') // ← Bron: trip_pilgrims
  .select(
    `
    booking_number,
    trips(id, reisnaam, startdatum, einddatum)
  `,
  )
  .eq('pilgrim_id', pilgrimId) // ← Filter: huidige pelgrim
  .not('booking_number', 'is', null);
```

### Stap 2: Haal mede-reizigers met dezelfde booking_numbers

```typescript
// lib/database.ts - regel 4218-4235
const { data: relatedPilgrims, error: relatedError } = await supabase
  .from('trip_pilgrims') // ← Bron: trip_pilgrims
  .select(
    `
    booking_number,
    pilgrim:pilgrims(id, voornaam, achternaam),
    trips(id, reisnaam, startdatum, einddatum)
  `,
  )
  .in('booking_number', bookingNumbers) // ← Filter: gedeelde booking_numbers
  .neq('pilgrim_id', pilgrimId); // ← Exclusie: niet de huidige pelgrim
```

---

## 3. Antwoorden op de Kernvragen

| Vraag                                     | Antwoord                                                                                |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| **Uit welke tabel wordt data opgehaald?** | `trip_pilgrims` (NIET `booking_pilgrims`)                                               |
| **Welke filter-conditie wordt gebruikt?** | `.eq('booking_number', ...)` en `.eq('pilgrim_id', ...)`                                |
| **Waarom leeg na annulering?**            | De records in `trip_pilgrims` worden verwijderd door STEP 7.6 in de cancel-booking flow |

---

## 4. Visualisatie van het Probleem

```
VÓÓR ANNULERING:
┌─────────────────┐     ┌──────────────────┐
│ trip_pilgrims   │     │ booking_pilgrims │
├─────────────────┤     ├──────────────────┤
│ pilgrim_1 ────────┐   │ pilgrim_1        │
│ pilgrim_2 ────────┼──▶│ pilgrim_2        │
│ (booking: ABC)  │     │ (booking: ABC)   │
└─────────────────┘     └──────────────────┘
        │
        ▼
  getRelatedPilgrims() ✅ → "Mede-reiziger: Jan"

NA ANNULERING:
┌─────────────────┐     ┌──────────────────┐
│ trip_pilgrims   │     │ booking_pilgrims │
├─────────────────┤     ├──────────────────┤
│ (LEEG - DELETE) │     │ pilgrim_1        │ ← Data BLIJFT bestaan!
│                 │     │ pilgrim_2        │
└─────────────────┘     └──────────────────┘
        │
        ▼
  getRelatedPilgrims() ❌ → "Er zijn geen relaties"
```

---

## 5. Database Schema Overzicht

### `trip_pilgrims` (Operationele tabel - WORDT VERWIJDERD bij annulering)

```sql
trip_pilgrims (
  id UUID,
  trip_id UUID,
  pilgrim_id UUID,
  booking_number TEXT,        -- Link naar boeking
  co_bookers_together BOOLEAN,
  room_type_booked TEXT,
  ...
)
```

### `booking_pilgrims` (Historische tabel - BLIJFT BEHOUDEN)

```sql
booking_pilgrims (
  id UUID,
  booking_id UUID,            -- Link naar boeking
  pilgrim_id UUID,
  first_name TEXT,
  last_name TEXT,
  ...
)
```

---

## 6. Conclusie

**Bevestigd:** De code is **100% afhankelijk van `trip_pilgrims`** data.

De historische relatie-informatie bestaat nog wél in `booking_pilgrims` (via `booking_id` → `bookings.booking_number`), maar de huidige `getRelatedPilgrims()` functie kijkt daar niet naar.

---

## 7. Mogelijke Oplossingen

### Optie A: Fallback naar `booking_pilgrims`

De functie `getRelatedPilgrims()` herschrijven om **ook** `booking_pilgrims` te raadplegen als `trip_pilgrims` geen resultaten geeft.

**Voordelen:**

- Historische relaties blijven zichtbaar na annulering
- Geen data verlies voor gebruikers

**Nadelen:**

- Complexere query logica
- Mogelijke performance impact

### Optie B: Accepteer huidige gedrag

De sectie toont alleen actieve reis-relaties. Na annulering verdwijnen de relaties.

**Voordelen:**

- Simpele, consistente logica
- "Opgeruimd" na annulering

**Nadelen:**

- Verlies van historische context voor organisator

### Optie C: Label toevoegen

Behoud huidige gedrag, maar maak duidelijk dat dit "Actieve reis-relaties" zijn (niet historisch).

---

## 8. Aanbeveling

**Optie A** verdient de voorkeur als de organisator historische relaties moet kunnen zien voor administratieve doeleinden. De implementatie zou als volgt werken:

1. Eerst `trip_pilgrims` checken (actieve relaties)
2. Als leeg → fallback naar `booking_pilgrims` JOIN `bookings` (historische relaties)
3. In de UI een indicator tonen of de relatie "actief" of "historisch" is
