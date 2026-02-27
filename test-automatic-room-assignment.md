# Test Plan voor Automatische Kamerindeling

## Database Wijzigingen Toepassen

Voordat de automatische kamerindeling getest kan worden, moeten de volgende database wijzigingen worden toegepast via de Supabase dashboard:

### 1. trip_pilgrims tabel uitbreiden

```sql
ALTER TABLE public.trip_pilgrims
ADD COLUMN IF NOT EXISTS booking_number VARCHAR(50),
ADD COLUMN IF NOT EXISTS co_bookers_together BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS room_type_booked VARCHAR(20) CHECK (room_type_booked IN ('2-persoons', '3-persoons', '4-persoons'));
```

### 2. room_availability tabel uitbreiden

```sql
ALTER TABLE public.room_availability
ADD COLUMN IF NOT EXISTS gender_type VARCHAR(10) CHECK (gender_type IN ('Man', 'Vrouw', 'Gemengd'));
```

### 3. Indexes toevoegen

```sql
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_booking_number ON public.trip_pilgrims(booking_number);
CREATE INDEX IF NOT EXISTS idx_trip_pilgrims_room_type_booked ON public.trip_pilgrims(room_type_booked);
CREATE INDEX IF NOT EXISTS idx_room_availability_gender_type ON public.room_availability(gender_type);
```

### 4. Bestaande records updaten

```sql
UPDATE public.room_availability
SET gender_type = 'Gemengd'
WHERE gender_type IS NULL;
```

## Test Scenario's

### Scenario 1: Co-bookers samen (co_bookers_together = JA)

**Setup:**

- 4 pelgrims met booking_number "BOOK001"
- co_bookers_together = true
- room_type_booked = "2-persoons" voor alle 4

**Verwacht resultaat:**

- 2 kamers van 2-persoons
- Alle 4 pelgrims in dezelfde kamers (gemengd geslacht toegestaan binnen boeking)

### Scenario 2: Co-bookers apart (co_bookers_together = NEE)

**Setup:**

- 4 pelgrims met booking_number "BOOK002"
- co_bookers_together = false
- 2 mannen, 2 vrouwen
- room_type_booked = "2-persoons" voor alle 4

**Verwacht resultaat:**

- 2 kamers van 2-persoons
- 1 kamer voor mannen, 1 kamer voor vrouwen
- Geen gemengde kamers

### Scenario 3: Restanten opvullen

**Setup:**

- Boeking 1: 5 pelgrims, 3-persoons kamers, co_bookers_together = JA
- Boeking 2: 3 pelgrims, 3-persoons kamers, co_bookers_together = NEE

**Verwacht resultaat:**

- Boeking 1: 1 volle kamer (3), 2 restanten
- Boeking 2: 1 volle kamer (3)
- Restanten van boeking 1 kunnen worden gecombineerd (binnen boeking)

### Scenario 4: Verschillende kamertypes

**Setup:**

- 2 pelgrims met 2-persoons kamer
- 3 pelgrims met 3-persoons kamer
- 4 pelgrims met 4-persoons kamer

**Verwacht resultaat:**

- Elke pelgrim krijgt het geboekte kamertype
- Geen overschrijding van capaciteit

## Test Stappen

1. **Database wijzigingen toepassen** via Supabase dashboard
2. **Test data invoeren** in trip_pilgrims tabel
3. **Kamerbeschikbaarheid instellen** via UI
4. **Automatische kamerindeling uitvoeren** via nieuwe knop
5. **Resultaten valideren** tegen business rules
6. **Edge cases testen** (onvoldoende capaciteit, etc.)

## Business Rules Validatie

### ✅ Regel A.1: Co-bookers samen

- Co-bookers met co_bookers_together = JA zitten samen per geboekt kamertype
- Gemengd geslacht toegestaan binnen dezelfde boeking

### ✅ Regel A.2: Co-bookers apart

- Co-bookers met co_bookers_together = NEE zitten gescheiden op geslacht
- Per geboekt kamertype

### ✅ Regel B: Tussen verschillende boekingen

- Geen gemengd geslacht tussen verschillende boekingen
- Restanten kunnen gecombineerd worden binnen hetzelfde geslacht

### ✅ Regel C: Restanten opvullen

- Eerst binnen dezelfde boeking
- Daarna tussen boekingen (met respect voor geslacht)

### ✅ Regel D: Kamer-gender

- Eerste pelgrim bepaalt gender van kamer
- Uitzondering: co_bookers_together = JA binnen boeking mag gemengd

### ✅ Regel E: Capaciteiten en validaties

- Geen overschrijding van kamer-capaciteit
- Alle pelgrims moeten toegewezen worden of in "Niet geplaatst" sectie

## Implementatie Status

- ✅ Database schema uitbreiding
- ✅ TypeScript interfaces
- ✅ Automatische kamerindeling algoritme
- ✅ UI integratie (knop toegevoegd)
- ⏳ Database wijzigingen toepassen
- ⏳ Testen en valideren
