# Analyse: Problemen met 'Missing Guide' Notificaties

## Context

De gebruiker ervaart twee problemen met de automatische melding "Groep heeft nog geen begeleider":

1. **Inhoud:** De tekst is incompleet - mist reisnaam en aantal dagen tot vertrek
2. **Volledigheid:** Slechts één groep krijgt een melding, terwijl er meerdere groepen zonder begeleider zijn

## Code Locatie

**Bestand:** `app/api/cron/daily-checks/route.ts`  
**Functie:** `checkMissingGuides()` (regel 576-716)

---

## 1. Query & Data Analyse

### Huidige Implementatie

```typescript
// Regel 630-639: Query voor groepen zonder begeleider
const { data: groups, error: groupsError } = await supabaseAdmin
  .from('groups')
  .select(
    `
    id,
    group_name,
    guide_id,
    trip_id
  `,
  )
  .eq('trip_id', trip.id)
  .is('guide_id', null);
```

### Bevindingen

✅ **Query is correct:**

- Haalt **alle** groepen\*\* op voor de specifieke trip (`trip.id`)
- Filtert correct op `guide_id IS NULL`
- Selecteert alle benodigde velden inclusief `trip_id`

✅ **Trip data is beschikbaar:**

- `trip.reisnaam` wordt opgehaald in de trips query (regel 595)
- `trip.startdatum` wordt opgehaald in de trips query (regel 596)
- Beide zijn beschikbaar binnen de `for (const trip of trips)` loop (regel 628)
- `daysUntilStart` wordt correct berekend (regel 651-657)

**Conclusie:** De data is volledig beschikbaar, maar wordt niet gebruikt in de message.

---

## 2. Message Construction Analyse

### Huidige Implementatie

```typescript
// Regel 692: Message constructie
message: `Groep '${group.group_name}' heeft nog geen begeleider. Wijs een begeleider toe via de groepspagina.`;
```

### Probleem Geïdentificeerd

❌ **Message mist cruciale informatie:**

- `trip.reisnaam` wordt **NIET** gebruikt in de message
- `daysUntilStart` wordt **NIET** gebruikt in de message
- Alleen `group.group_name` wordt gebruikt

### Beschikbare Data (niet gebruikt)

```typescript
// Regel 651-657: Berekening van dagen tot vertrek
const tripStartDate = new Date(trip.startdatum);
tripStartDate.setHours(0, 0, 0, 0);
const todayDate = new Date(today);
todayDate.setHours(0, 0, 0, 0);

const timeDiff = tripStartDate.getTime() - todayDate.getTime();
const daysUntilStart = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));
// ⚠️ Deze variabele wordt alleen gebruikt voor urgency, niet voor message!
```

**Conclusie:** De message moet worden uitgebreid met:

- `trip.reisnaam` (bijv. "van reis 'Umrah 2026'")
- `daysUntilStart` (bijv. "Vertrek over 5 dagen")

---

## 3. Loop & Deduplicatie Analyse

### Huidige Implementatie

```typescript
// Regel 660: Loop door alle groepen
for (const group of groups) {
  groupsChecked++;

  // Regel 663-671: Check of er al een alert bestaat
  const { data: existingAlert, error: checkError } = await supabaseAdmin
    .from('org_alerts')
    .select('id')
    .eq('trip_id', trip.id)
    .eq('category', 'operationeel')
    .eq('title', 'Geen begeleider toegewezen')
    .eq('is_resolved', false)
    .like('message', `%Groep '${group.group_name}'%`)
    .maybeSingle();

  // Regel 678-682: Skip als alert al bestaat
  if (existingAlert) {
    console.log(
      `[DailyChecks] Open alert already exists for group ${group.group_name} on trip ${trip.id}, skipping`,
    );
    alertsSkipped++;
    continue;
  }

  // Regel 684-695: Maak nieuwe alert aan
  // ...
}
```

### Analyse van de Deduplicatie Logica

✅ **Loop is correct:**

- Gebruikt `for (const group of groups)` - iterates over **alle** groepen
- Geen `find()` of `some()` die zou stoppen na eerste match

✅ **Deduplicatie check is specifiek per groep:**

- Checkt op `trip_id` (regel 666) - correct, want alerts zijn per trip
- Checkt op `title` (regel 668) - correct, specifiek voor deze alert type
- Checkt op `message` met LIKE pattern voor specifieke `group.group_name` (regel 670) - **Dit is de key!**
- Gebruikt `.maybeSingle()` - stopt na eerste match, wat correct is

### Mogelijk Probleem

⚠️ **Potentieel issue met LIKE query:**

- De LIKE query zoekt naar `%Groep '${group.group_name}'%` in de message
- Als de message structuur in de toekomst verandert, kan de LIKE query falen
- **Maar:** Dit zou niet moeten voorkomen dat meerdere groepen alerts krijgen, omdat elke groep een unieke `group_name` heeft

### Conclusie

De loop en deduplicatie logica ziet er correct uit. Als er slechts één groep een alert krijgt terwijl er meerdere zijn, kan dit komen door:

1. **Database constraint issue:** Mogelijk een unieke constraint op `(trip_id, title, is_resolved)` die niet verwacht wordt
2. **Message matching issue:** Als de LIKE query niet correct matcht op de specifieke group_name
3. **Error handling:** Als er een error optreedt bij het aanmaken van de tweede alert, wordt deze geskipped zonder duidelijk log

**Aanbeveling:** Voeg meer logging toe om te zien waarom alerts worden geskipped.

---

## 4. Action Link Analyse

### Huidige Implementatie

```typescript
// Regel 693: Action link
action_link: `/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`;
```

✅ **Action link is correct:**

- Gebruikt `trip.id` (beschikbaar in de loop)
- Gebruikt `group.id` (beschikbaar in de loop)
- Route structuur: `/dashboard/organisator/reizen/[trip_id]/groepen/[group_id]`
- Dit is de correcte route zoals gewenst

**Conclusie:** Geen wijziging nodig voor de action link.

---

## 5. Samenvatting van Problemen

### Probleem 1: Incomplete Message

**Huidige message:**

```
Groep 'Groep 2' heeft nog geen begeleider. Wijs een begeleider toe via de groepspagina.
```

**Gewenste message:**

```
Groep 'Groep 2' van reis 'Umrah 2026' heeft nog geen begeleider. Vertrek over 5 dagen. Wijs een begeleider toe via de groepspagina.
```

**Oorzaak:** `trip.reisnaam` en `daysUntilStart` worden niet geïnterpoleerd in de message string.

### Probleem 2: Slechts één groep krijgt alert

**Mogelijke oorzaken:**

1. **Database constraint:** Mogelijk een unieke constraint die meerdere alerts per trip blokkeert
2. **Error handling:** Errors worden gelogd maar alerts worden geskipped zonder duidelijkheid
3. **Deduplicatie bug:** De LIKE query matcht mogelijk verkeerd

**Oorzaak:** Onbekend - code ziet er correct uit, maar er kan een runtime issue zijn.

---

## 6. Voorstel voor Fix

### Fix 1: Uitbreiden Message

```typescript
// Regel 692: Nieuwe message constructie
message: `Groep '${group.group_name}' van reis '${trip.reisnaam}' heeft nog geen begeleider. Vertrek over ${daysUntilStart} ${daysUntilStart === 1 ? 'dag' : 'dagen'}. Wijs een begeleider toe via de groepspagina.`;
```

**Details:**

- Voeg `trip.reisnaam` toe: `van reis '${trip.reisnaam}'`
- Voeg `daysUntilStart` toe: `Vertrek over ${daysUntilStart} ${daysUntilStart === 1 ? 'dag' : 'dagen'}`
- Behoud bestaande tekst: "Wijs een begeleider toe via de groepspagina."

### Fix 2: Verbeter Error Handling & Logging

```typescript
// Regel 660-704: Verbeterde loop met betere logging
for (const group of groups) {
  groupsChecked++;

  console.log(
    `[DailyChecks] Processing group ${group.group_name} (ID: ${group.id}) for trip ${trip.reisnaam}`,
  );

  // ... existing alert check ...

  if (existingAlert) {
    console.log(
      `[DailyChecks] ⚠️ Open alert already exists for group ${group.group_name} on trip ${trip.id}, skipping`,
    );
    alertsSkipped++;
    continue;
  }

  // ... create alert ...

  if (insertError) {
    console.error(
      `[DailyChecks] ❌ Error creating alert for group ${group.id} on trip ${trip.id}:`,
      insertError,
    );
    // ⚠️ Mogelijk hier het probleem: error wordt gelogd maar loop gaat door
    continue;
  }

  console.log(
    `[DailyChecks] ✅ Alert created for group ${group.group_name} on trip ${trip.reisnaam}`,
  );
  alertsCreated++;
}
```

**Aanbevelingen:**

1. Voeg meer gedetailleerde logging toe bij elke stap
2. Log het aantal groepen dat wordt gevonden vs. aantal alerts dat wordt aangemaakt
3. Check of er database constraints zijn die meerdere alerts per trip blokkeren

### Fix 3: Verbeter Deduplicatie Check

```typescript
// Optie A: Gebruik group_id in plaats van message LIKE (als er een group_id veld is in org_alerts)
const { data: existingAlert, error: checkError } = await supabaseAdmin
  .from('org_alerts')
  .select('id')
  .eq('trip_id', trip.id)
  .eq('category', 'operationeel')
  .eq('title', 'Geen begeleider toegewezen')
  .eq('is_resolved', false)
  .eq('group_id', group.id) // Als dit veld bestaat
  .maybeSingle();

// Optie B: Gebruik metadata veld (als beschikbaar)
// Check of org_alerts een metadata JSONB veld heeft waar group_id in kan worden opgeslagen
```

**Aanbeveling:** Check de database schema voor `org_alerts` om te zien of er een `group_id` of `metadata` veld is dat gebruikt kan worden voor betere deduplicatie.

---

## 7. Database Schema Check Aanbeveling

**Te controleren:**

1. Heeft `org_alerts` tabel een `group_id` kolom?
2. Zijn er unique constraints op `(trip_id, title, is_resolved)` of vergelijkbaar?
3. Is er een `metadata` JSONB veld dat gebruikt kan worden voor group_id?

**Query voor verificatie:**

```sql
-- Check schema van org_alerts
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'org_alerts'
ORDER BY ordinal_position;

-- Check constraints
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'org_alerts';
```

---

## 8. Test Scenario's

### Scenario 1: Meerdere groepen zonder begeleider

**Setup:**

- Trip: "Umrah 2026" (vertrek over 5 dagen)
- Groep 2: geen begeleider
- Groep 3: geen begeleider

**Verwacht resultaat:**

- 2 alerts worden aangemaakt
- Alert 1: "Groep 'Groep 2' van reis 'Umrah 2026' heeft nog geen begeleider. Vertrek over 5 dagen..."
- Alert 2: "Groep 'Groep 3' van reis 'Umrah 2026' heeft nog geen begeleider. Vertrek over 5 dagen..."

### Scenario 2: Eén groep zonder begeleider

**Setup:**

- Trip: "Umrah 2026" (vertrek over 2 dagen)
- Groep 1: heeft begeleider
- Groep 2: geen begeleider

**Verwacht resultaat:**

- 1 alert wordt aangemaakt
- Alert: "Groep 'Groep 2' van reis 'Umrah 2026' heeft nog geen begeleider. Vertrek over 2 dagen..."

---

## 9. Conclusie

### Gevonden Problemen

1. ✅ **Message is incompleet** - mist `trip.reisnaam` en `daysUntilStart`
2. ⚠️ **Mogelijk probleem met meerdere alerts** - code ziet er correct uit, maar runtime gedrag suggereert anders

### Aanbevolen Acties

1. **Direct fix:** Uitbreiden message met reisnaam en dagen tot vertrek
2. **Debugging:** Voeg uitgebreide logging toe om te zien waarom slechts één alert wordt aangemaakt
3. **Database check:** Verifieer schema en constraints van `org_alerts` tabel
4. **Test:** Test met meerdere groepen zonder begeleider om het probleem te reproduceren

### Prioriteit

- **Hoog:** Message uitbreiden (eenvoudige fix)
- **Middel:** Debugging en logging verbeteren
- **Laag:** Database schema verificatie (als debugging geen resultaat geeft)
