# Analyse: Occupancy Bepaling Logica in Booking Public Config API

## 📍 Locatie

De occupancy-bepaling logica staat in:

```
supabase/functions/booking-public-config/index.ts
```

## 🔍 Exacte Codefragment

```typescript
// Transform room types to required format
// Extract occupancy from room_type (e.g., "2-persoons" -> 2)
const extractOccupancy = (roomType: string): number => {
  const match = roomType.match(/(\d+)/);
  return match ? parseInt(match[1]) : 2; // Default to 2 if no number found
};

const roomtypes = roomTypes.map((rt) => ({
  room_type_count_id: rt.id,
  room_type_label: rt.room_type || 'Unknown',
  occupancy: extractOccupancy(rt.room_type || '2-persoons'),
  quantity: rt.count || 0,
  unit_price_per_person: rt.price_per_person || 0,
  price_label: rt.price_label || null,
  is_bookable: rt.is_bookable ?? true,
}));
```

---

## 📋 Stap-voor-stap Logica Uitleg

### Stap 1: Bronkolom

- **Kolom gebruikt:** `room_type_counts.room_type` (VARCHAR(50))
- **Voorbeelden van waarden:**
  - `"2-persoons"`
  - `"3-persoons"`
  - `"4-persoons"`
  - `"1-persoonskamer"`

### Stap 2: String Parsing

- **Methode:** JavaScript `String.match()` met regex
- **Regex pattern:** `/(\d+)/`
- **Wat het doet:**
  - Zoekt naar het **eerste aaneengesloten getal** in de string
  - Capture group `(\d+)` vangt het getal op
  - Retourneert een array met de match, of `null` als geen match

**Voorbeelden:**

- `"2-persoons".match(/(\d+)/)` → `["2", "2"]` (match[0] = volledige match, match[1] = capture group)
- `"3-persoonskamer".match(/(\d+)/)` → `["3", "3"]`
- `"Double room".match(/(\d+)/)` → `null`

### Stap 3: Conversie naar Number

- **Methode:** `parseInt(match[1])`
- **Wat het doet:**
  - Converteert de eerste capture group (het getal) naar een integer
  - `match[1]` is de eerste capture group uit de regex

### Stap 4: Fallback Logica

- **Als match gevonden:** Retourneert het geparsede getal
- **Als geen match:** Retourneert `2` (hardcoded default)
- **Als `room_type` NULL/undefined:** Gebruikt eerst `"2-persoons"` als fallback string, dan extractie

### Stap 5: Aannames over Structuur

De logica gaat uit van:

- ✅ Het **eerste getal** in de string is altijd de occupancy
- ✅ Format is meestal: `"{nummer}-persoons"` of `"{nummer}-persoonskamer"`
- ⚠️ Als er geen getal is, wordt `2` gebruikt (mogelijk incorrect)

---

## ⚠️ Problemen met Huidige Logica

### 1. Beperkte Pattern Matching

- **Werkt alleen** als het eerste getal in de string de occupancy is
- **Probleem:** Als er meerdere getallen zijn, pakt het de eerste (mogelijk verkeerd)
- **Voorbeeld:** `"Suite 202 voor 2 personen"` → pakt `202` in plaats van `2`

### 2. Geen Validatie

- Geen check of het getal logisch is (bijv. tussen 1-10)
- Geen check of de string een bekende structuur heeft
- Geen error handling voor edge cases

### 3. Taalafhankelijk

- **Werkt alleen** met Nederlandse labels (`"-persoons"`)
- **Probleem bij Engelstalige labels:**
  - `"2-person room"` → `2` ✅ (toevallig goed)
  - `"Double room"` → `2` ⚠️ (fallback, mogelijk correct maar niet zeker)
  - `"Single"` → `2` ❌ (fallback, zou 1 moeten zijn)
  - `"Twin room"` → `2` ⚠️ (fallback, mogelijk correct)

### 4. Geen Consistentie Check

- Deze logica staat **alleen** in `booking-public-config/index.ts`
- Andere API's (zoals `booking-calculate`) gebruiken deze extractie **niet** (nog niet geïmplementeerd)
- Geen gedeelde utility functie voor hergebruik

---

## 🧪 Test Cases: Wat Gebeurt Er?

| Input String        | Regex Match | Result         | Correct? | Opmerking                                   |
| ------------------- | ----------- | -------------- | -------- | ------------------------------------------- |
| `"2-persoons"`      | `"2"`       | `2`            | ✅       | Perfect                                     |
| `"3-persoonskamer"` | `"3"`       | `3`            | ✅       | Perfect                                     |
| `"1-persoons"`      | `"1"`       | `1`            | ✅       | Perfect                                     |
| `"4-persoons"`      | `"4"`       | `4`            | ✅       | Perfect                                     |
| `"Double room"`     | Geen match  | `2` (fallback) | ⚠️       | Mogelijk fout                               |
| `"Single"`          | Geen match  | `2` (fallback) | ❌       | **Fout! Zou 1 moeten zijn**                 |
| `"Suite 202"`       | `"202"`     | `202`          | ❌       | **Fout! Pakt kamer nummer, niet occupancy** |
| `"Luxe 4-persoons"` | `"4"`       | `4`            | ✅       | Werkt (pakt eerste getal)                   |
| `"Twin room"`       | Geen match  | `2` (fallback) | ⚠️       | Mogelijk correct, maar niet zeker           |
| `"1-persoonskamer"` | `"1"`       | `1`            | ✅       | Perfect                                     |
| `NULL`              | N/A         | `2` (fallback) | ⚠️       | Onbekend (gebruikt "2-persoons" eerst)      |
| `""` (leeg)         | N/A         | `2` (fallback) | ⚠️       | Onbekend                                    |

---

## 🔄 Consistentie in Andere API's

### Huidige Status

- ✅ **Alleen geïmplementeerd in:** `booking-public-config/index.ts`
- ❌ **Niet geïmplementeerd in:**
  - `booking-calculate/index.ts` (nog TODO)
  - `booking-create/index.ts` (nog TODO)
  - Andere booking API's

### Probleem

- **Geen gedeelde utility functie** voor occupancy extractie
- Elke API zou zijn eigen logica kunnen implementeren (inconsistentie risico)
- Geen single source of truth

---

## 🌍 Ondersteuning voor Toekomstige Labels

### ❌ Huidige Logica Ondersteunt NIET:

1. **Engelstalige labels:**
   - `"2-person room"` → `2` ✅ (toevallig goed)
   - `"Single room"` → `2` ❌ (zou 1 moeten zijn)
   - `"Double room"` → `2` ⚠️ (mogelijk correct, maar niet zeker)
   - `"Triple room"` → `2` ❌ (zou 3 moeten zijn)

2. **Variabele formats:**
   - `"Luxe suite voor 4 personen"` → `4` ✅ (toevallig goed)
   - `"Kamer geschikt voor 2-3 personen"` → `2` ⚠️ (pakt eerste getal)
   - `"Suite 202"` → `202` ❌ (pakt kamer nummer)

3. **Labels zonder cijfers:**
   - `"Single"` → `2` ❌ (fallback)
   - `"Double"` → `2` ⚠️ (fallback)
   - `"Twin"` → `2` ⚠️ (fallback)

4. **Meerdere getallen:**
   - `"Suite 202 voor 2 personen"` → `202` ❌ (pakt eerste getal, niet occupancy)

---

## 💡 Aanbevolen Verbeteringen

### 1. Database Kolom Toevoegen (Beste Oplossing)

```sql
ALTER TABLE room_type_counts
ADD COLUMN occupancy INTEGER;
```

- **Voordeel:** Single source of truth
- **Voordeel:** Geen parsing nodig
- **Voordeel:** Werkt met alle talen/formats

### 2. Gedeelde Utility Functie

Maak een functie in `_shared/booking/`:

```typescript
// supabase/functions/_shared/booking/room.utils.ts
export function extractOccupancyFromRoomType(roomType: string): number | null {
  // Verbeterde logica met validatie
  // Retourneert null in plaats van default
}
```

### 3. Validatie Toevoegen

```typescript
const occupancy = extractOccupancy(rt.room_type);
if (occupancy < 1 || occupancy > 10) {
  console.warn(`Invalid occupancy ${occupancy} for room type ${rt.room_type}`);
  // Fallback of error
}
```

### 4. Betere Fallback Strategie

- Gebruik `null` in plaats van hardcoded `2`
- Of gooi een error als occupancy niet bepaald kan worden
- Of gebruik een configuratie tabel met mappings

### 5. Configuratie Mapping

Maak een mapping tabel of configuratie:

```typescript
const OCCUPANCY_MAPPINGS = {
  single: 1,
  double: 2,
  twin: 2,
  triple: 3,
  // etc.
};
```

---

## 📊 Samenvatting

### Huidige Implementatie

- ✅ Werkt voor Nederlandse labels met format `"{nummer}-persoons"`
- ⚠️ Gebruikt hardcoded fallback `2` bij geen match
- ❌ Ondersteunt geen Engelstalige labels zonder cijfers
- ❌ Kan verkeerde waarde pakken bij meerdere getallen
- ❌ Geen validatie of error handling

### Risico's

1. **Incorrecte occupancy** bij labels zonder cijfers
2. **Inconsistentie** tussen verschillende API's
3. **Geen toekomstbestendigheid** voor andere talen/formats

### Aanbeveling

**Voeg `occupancy` kolom toe aan `room_type_counts` tabel** - dit is de meest betrouwbare en toekomstbestendige oplossing.

---

**Document gegenereerd:** 2025-02-24  
**Gebaseerd op:** `supabase/functions/booking-public-config/index.ts` (regels 224-239)
