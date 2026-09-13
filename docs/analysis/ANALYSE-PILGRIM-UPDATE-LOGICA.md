# Analyse: Welke Pelgrims Worden Geüpdatet?

## 🔍 Huidige Logica Analyse

### Functie: `get_pilgrims_with_trip_windows`

**Wat de functie doet**:

1. **pelgrim_trips CTE** (regels 21-44):

   ```sql
   FROM users u
   JOIN pilgrims p ON u.auth_user_id = p.auth_user_id
   JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id  -- ⚠️ INNER JOIN!
   JOIN trips t ON tp.trip_id = t.id
   ```

   **Belangrijk**: Dit gebruikt **INNER JOIN** op `trip_pilgrims`, wat betekent:
   - ✅ Pelgrims **MET** trips worden meegenomen
   - ❌ Pelgrims **ZONDER** trips worden **NIET** meegenomen

2. **Filter op relevante trips** (regel 41):

   ```sql
   AND p_current_date <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
   ```

   Dit betekent:
   - ✅ Trips die binnen 30 dagen na het window eind vallen worden meegenomen
   - ❌ Trips die meer dan 30 dagen geleden zijn afgelopen worden **NIET** meegenomen

3. **pelgrim_windows CTE** (regels 45-52):
   - Groepeert per `user_id`
   - Checkt of `p_current_date BETWEEN window_start AND window_end` (BOOL_OR)
   - Als **minstens één trip** binnen window valt → `binnen_window = true`

4. **Finale selectie** (regels 53-64):
   - Alleen pelgrims waar `huidige_status != moet_actief_zijn_status`
   - Dus alleen als de status **moet worden geüpdatet**

---

## ❌ Probleem: Welke Pelgrims Worden NIET Geüpdatet?

### 1. Pelgrims Zonder Trips

**Situatie**: Pelgrim heeft status `'actief'` maar is niet gekoppeld aan een trip.

**Waarom niet geüpdatet**:

- De functie gebruikt `INNER JOIN trip_pilgrims`
- Pelgrims zonder trips worden niet meegenomen in de query
- Ze verschijnen niet in `pelgrim_trips` CTE
- Ze worden niet geüpdatet naar `'inactief'`

**Voorbeeld**:

```sql
-- Deze pelgrim wordt NIET geüpdatet:
SELECT u.id, u.status, COUNT(tp.id) as aantal_trips
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id
LEFT JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
WHERE u.status = 'actief'
  AND COUNT(tp.id) = 0  -- Geen trips
```

### 2. Pelgrims met Alleen Oude Trips (> 30 dagen geleden)

**Situatie**: Pelgrim heeft status `'actief'` maar alle trips zijn meer dan 30 dagen geleden afgelopen.

**Waarom niet geüpdatet**:

- Filter op regel 41: `p_current_date <= ((t.einddatum + ...) + INTERVAL '30 days')`
- Als alle trips ouder zijn dan 30 dagen, worden ze niet meegenomen
- Pelgrim verschijnt niet in `pelgrim_trips` CTE
- Ze worden niet geüpdatet naar `'inactief'`

**Voorbeeld**:

```sql
-- Deze pelgrim wordt NIET geüpdatet:
-- Trip einddatum: 2025-10-01
-- auto_deactiveer_pelgrims_dagen_na_reis: 3
-- Window eind: 2025-10-04
-- Huidige datum: 2025-11-19
-- Verschil: 46 dagen (meer dan 30 dagen)
```

### 3. Pelgrims met Trips Buiten het 30-dagen Window

**Situatie**: Pelgrim heeft trips, maar ze zijn net buiten het 30-dagen relevante window.

**Waarom niet geüpdatet**:

- Zelfde reden als punt 2
- De 30-dagen filter sluit deze trips uit

---

## ✅ Welke Pelgrims Worden WEL Geüpdatet?

### 1. Pelgrims Binnen Trip Window (moeten actief zijn)

**Situatie**: Pelgrim heeft status `'inactief'` maar valt binnen het toegangswindow van een trip.

**Wordt geüpdatet**: `'inactief'` → `'actief'`

**Voorbeeld**:

- Trip startdatum: 2025-11-25
- toon_reisschema_dagen_voor_vertrek: 7
- Window start: 2025-11-18
- Huidige datum: 2025-11-19
- Pelgrim status: `'inactief'`
- **Wordt geüpdatet**: ✅ Ja, naar `'actief'`

### 2. Pelgrims Buiten Trip Window (moeten inactief zijn)

**Situatie**: Pelgrim heeft status `'actief'` maar valt buiten het toegangswindow van alle trips.

**Wordt geüpdatet**: `'actief'` → `'inactief'`

**Voorbeeld**:

- Trip einddatum: 2025-11-10
- auto_deactiveer_pelgrims_dagen_na_reis: 3
- Window eind: 2025-11-13
- Huidige datum: 2025-11-19
- Pelgrim status: `'actief'`
- **Wordt geüpdatet**: ✅ Ja, naar `'inactief'` (als trip binnen 30 dagen window valt)

---

## 🎯 Antwoord op Je Vraag

**Vraag**: "Zijn dat ook pelgrims die actief zijn, maar niet aan een actieve reis zijn gekoppeld?"

**Antwoord**: **NEE, die worden NIET geüpdatet!**

**Reden**:

1. De functie gebruikt `INNER JOIN trip_pilgrims`
2. Pelgrims zonder trips worden niet meegenomen
3. Ze verschijnen niet in de resultaten
4. Ze worden niet geüpdatet naar `'inactief'`

---

## 🔧 Wat Zou Moeten Gebeuren?

### Scenario 1: Pelgrim Zonder Trips

**Huidige situatie**: Status `'actief'`, geen trips
**Verwacht gedrag**: Moet worden geüpdatet naar `'inactief'`
**Huidig gedrag**: Wordt NIET geüpdatet ❌

### Scenario 2: Pelgrim met Alleen Oude Trips

**Huidige situatie**: Status `'actief'`, alleen trips > 30 dagen geleden
**Verwacht gedrag**: Moet worden geüpdatet naar `'inactief'`
**Huidig gedrag**: Wordt NIET geüpdatet ❌

---

## 💡 Mogelijke Oplossingen

### Oplossing 1: LEFT JOIN + Check op Geen Trips

Wijzig de functie om ook pelgrims zonder trips te includeren:

```sql
WITH pelgrim_trips AS (
  -- Huidige logica voor pelgrims MET trips
  ...
),
pelgrims_zonder_trips AS (
  -- Nieuwe logica voor pelgrims ZONDER trips
  SELECT DISTINCT
    u.id AS user_id,
    u.status AS huidige_status
  FROM users u
  JOIN pilgrims p ON u.auth_user_id = p.auth_user_id
                 AND u.organisatie_id = p.organisatie_id
  LEFT JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
  WHERE u.organisatie_id = p_organisatie_id
    AND tp.id IS NULL  -- Geen trips
    AND u.status = 'actief'  -- Alleen actieve pelgrims moeten worden geüpdatet
),
-- Combineer beide
...
```

### Oplossing 2: Verwijder 30-dagen Limiet

Verwijder of verhoog de 30-dagen limiet zodat alle relevante trips worden meegenomen:

```sql
-- Huidig:
AND p_current_date <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')

-- Mogelijk:
AND p_current_date <= ((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '90 days')
-- Of helemaal verwijderen als je alle trips wilt checken
```

### Oplossing 3: Aparte Query voor Pelgrims Zonder Trips

Voeg een aparte query toe in de Edge Function voor pelgrims zonder trips:

```typescript
// In Edge Function, na de huidige logica:
// Get pilgrims without trips who are active
const { data: pilgrimsWithoutTrips, error: noTripsError } = await supabase
  .from('users')
  .select(
    `
    id,
    status,
    organisatie_id,
    pilgrim:pilgrims!inner(id)
  `,
  )
  .eq('organisatie_id', org.id)
  .eq('status', 'actief')
  .not('pilgrim.trip_pilgrims', 'is', null); // Geen trips
```

---

## 📊 Verificatie Queries

### Check Pelgrims Zonder Trips Die Actief Zijn

```sql
-- Vind pelgrims die actief zijn maar geen trips hebben
SELECT
  u.id AS user_id,
  u.status,
  u.organisatie_id,
  o.bedrijfsnaam,
  COUNT(tp.id) AS aantal_trips
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id
               AND u.organisatie_id = p.organisatie_id
JOIN organisaties o ON u.organisatie_id = o.id
LEFT JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
WHERE u.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'  -- Vervang met je organisatie_id
  AND u.status = 'actief'
GROUP BY u.id, u.status, u.organisatie_id, o.bedrijfsnaam
HAVING COUNT(tp.id) = 0;
```

### Check Pelgrims met Alleen Oude Trips

```sql
-- Vind pelgrims die actief zijn maar alleen oude trips hebben (> 30 dagen)
SELECT
  u.id AS user_id,
  u.status,
  MAX((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days') AS laatste_relevante_datum,
  (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE AS huidige_datum
FROM users u
JOIN pilgrims p ON u.auth_user_id = p.auth_user_id
               AND u.organisatie_id = p.organisatie_id
JOIN trip_pilgrims tp ON tp.pilgrim_id = p.id
JOIN trips t ON tp.trip_id = t.id
WHERE u.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'  -- Vervang met je organisatie_id
  AND u.status = 'actief'
  AND t.startdatum IS NOT NULL
  AND t.einddatum IS NOT NULL
GROUP BY u.id, u.status
HAVING MAX((t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)) + INTERVAL '30 days')
       < (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::DATE;
```

---

## 🎯 Conclusie

**Huidige situatie**:

- ✅ Pelgrims met trips binnen/buiten window → Worden geüpdatet
- ❌ Pelgrims zonder trips → Worden **NIET** geüpdatet
- ❌ Pelgrims met alleen oude trips (> 30 dagen) → Worden **NIET** geüpdatet

**Verwacht gedrag**:

- Pelgrims zonder trips die actief zijn → Moeten naar `'inactief'`
- Pelgrims met alleen oude trips die actief zijn → Moeten naar `'inactief'`

**Aanbeveling**:

- Pas de functie aan om ook pelgrims zonder trips te includeren
- Of verhoog/verwijder de 30-dagen limiet
- Of voeg aparte logica toe in de Edge Function
