# Technische Analyse: Account Activatie Logica op basis van `trip_settings`

## 📋 Overzicht

Deze analyse documenteert hoe accounts worden geactiveerd (of gedeactiveerd) op basis van de instelling `toon_reisschema_dagen_voor_vertrek` in de tabel `trips`. Dit mechanisme bepaalt wanneer pelgrims toegang krijgen tot hun account en het reisschema.

---

## 1. Database Functies & Logica

### 1.1 Core Database Functie: `get_pilgrims_with_trip_windows`

**Bestand:** `fix-get-pilgrims-with-trip-windows-ambiguous.sql`

**Functie Signature:**
```sql
CREATE OR REPLACE FUNCTION get_pilgrims_with_trip_windows(
  p_organisatie_id UUID,
  p_current_date DATE
)
RETURNS TABLE (
  user_id UUID,
  huidige_status VARCHAR(20),
  moet_actief_zijn_status VARCHAR(20)
)
```

**Logica:**

#### Stap 1: Bereken Toegangswindow
```sql
-- Window start: startdatum - toon_reisschema_dagen_voor_vertrek
-- Window eind: einddatum + auto_deactiveer_pilgrims_dagen_na_reis
window_start := t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)
window_end := t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0)
```

**Voorbeeld:**
- Trip startdatum: `2025-06-01`
- `toon_reisschema_dagen_voor_vertrek`: `7`
- Trip einddatum: `2025-06-10`
- `auto_deactiveer_pelgrims_dagen_na_reis`: `3`
- **Window:** `2025-05-25` (startdatum - 7 dagen) tot `2025-06-13` (einddatum + 3 dagen)

#### Stap 2: Check of Pelgrim binnen Window valt
```sql
SELECT BOOL_OR(
  p_current_date BETWEEN window_start AND window_end
) AS binnen_window
```

#### Stap 3: Bepaal Status
```sql
CASE 
  WHEN binnen_window THEN 'actief'
  ELSE 'inactief'
END AS moet_actief_zijn_status
```

**Belangrijke Details:**
- ✅ **Multi-Trip Support:** Als pelgrim binnen window valt van **minstens één trip** → `'actief'`
- ✅ **Relevante Trips:** Checkt alleen trips die nog relevant zijn (binnen 30 dagen na window eind)
- ✅ **Return Filter:** Retourneert alleen pelgrims waar `huidige_status != moet_actief_zijn_status` (dus alleen die geüpdatet moeten worden)

---

### 1.2 Helper Functie: `update_pilgrim_status_for_user`

**Bestand:** `create-update-pilgrim-status-for-user-function.sql`

**Functie Signature:**
```sql
CREATE OR REPLACE FUNCTION update_pilgrim_status_for_user(
  p_user_id UUID,
  p_organisatie_id UUID
)
RETURNS VOID
```

**Gebruik:**
- Wordt aangeroepen **direct na het koppelen van een pelgrim aan een trip** (bij import of handmatig toevoegen)
- Bepaalt direct de juiste status op basis van huidige datum

**Code Snippet (regel 48-64):**
```sql
SELECT COALESCE(BOOL_OR(
  current_date_local BETWEEN 
    (t.startdatum - COALESCE(t.toon_reisschema_dagen_voor_vertrek, 0)) AND
    (t.einddatum + COALESCE(t.auto_deactiveer_pelgrims_dagen_na_reis, 0))
), false) INTO binnen_window
FROM trip_pilgrims tp
JOIN trips t ON tp.trip_id = t.id
JOIN pilgrims p ON tp.pilgrim_id = p.id
JOIN users u ON u.auth_user_id = p.auth_user_id 
             AND u.organisatie_id = p.organisatie_id
WHERE u.id = p_user_id
  AND u.organisatie_id = p_organisatie_id
```

**Update Logica (regel 79-102):**
```sql
IF oude_status != nieuwe_status THEN
  UPDATE users
  SET 
    status = nieuwe_status,
    updated_at = NOW()
  WHERE id = p_user_id
    AND organisatie_id = p_organisatie_id;
  
  -- Log de update
  INSERT INTO pilgrim_status_updates_log (...)
END IF;
```

---

### 1.3 Database Trigger: `trip_dates_changed_update_pilgrim_status`

**Bestand:** `backup_schema_v1_payments_completed.sql` (regel 4826)

**Trigger Definitie:**
```sql
CREATE OR REPLACE TRIGGER "trip_dates_changed_update_pilgrim_status" 
AFTER UPDATE OF "startdatum", "einddatum", "toon_reisschema_dagen_voor_vertrek", 
                "auto_deactiveer_pilgrims_dagen_na_reis", "status" 
ON "public"."trips" 
FOR EACH ROW 
WHEN (
  ("old"."startdatum" IS DISTINCT FROM "new"."startdatum") OR 
  ("old"."einddatum" IS DISTINCT FROM "new"."einddatum") OR 
  ("old"."toon_reisschema_dagen_voor_vertrek" IS DISTINCT FROM "new"."toon_reisschema_dagen_voor_vertrek") OR 
  ("old"."auto_deactiveer_pelgrims_dagen_na_reis" IS DISTINCT FROM "new"."auto_deactiveer_pelgrims_dagen_na_reis") OR 
  ("old"."status" IS DISTINCT FROM "new"."status")
) 
EXECUTE FUNCTION "public"."update_pilgrim_status_for_trip"();
```

**Trigger Functie:** `update_pilgrim_status_for_trip()`

**Locatie:** `fix-trigger-deactivatie.sql`

**Logica:**
- Wordt automatisch getriggerd wanneer trip data verandert
- Loopt door alle pelgrims van die trip
- Berekent window op basis van nieuwe trip data
- Update `users.status` als pelgrim binnen/buiten window valt
- Checkt ook andere trips van dezelfde pelgrim (multi-trip support)

**Code Snippet (regel 34-35):**
```sql
trip_window_start := NEW.startdatum - COALESCE(NEW.toon_reisschema_dagen_voor_vertrek, 0);
trip_window_end := NEW.einddatum + COALESCE(NEW.auto_deactiveer_pelgrims_dagen_na_reis, 0);
```

---

## 2. Cron Job (Tijdgestuurde Activatie)

### 2.1 Next.js API Route

**Bestand:** `app/api/cron/update-pilgrim-status/route.ts`

**Trigger:**
- **Vercel Cron** (via `x-vercel-cron` header)
- **Of** API key authenticatie (`CRON_SECRET`)
- **Frequentie:** Dagelijks (moet geconfigureerd worden in `vercel.json`)

**Flow:**

#### Stap 1: Authenticatie
```typescript
const vercelCronHeader = req.headers.get('x-vercel-cron')
const isVercelCron = vercelCronHeader === '1'

if (CRON_SECRET && !isVercelCron) {
  // Check API key
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
}
```

#### Stap 2: Haal Organisaties op
```typescript
const { data: organisaties } = await supabaseAdmin
  .from('organisaties')
  .select('id, bedrijfsnaam')
  .eq('status', 'actief')
```

#### Stap 3: Roep Database Functie aan
```typescript
const { data: pelgrims } = await supabaseAdmin.rpc(
  'get_pilgrims_with_trip_windows',
  {
    p_organisatie_id: org.id,
    p_current_date: currentDateString // Format: 'YYYY-MM-DD'
  }
)
```

#### Stap 4: Update User Status
```typescript
if (pelgrim.huidige_status !== pelgrim.moet_actief_zijn_status) {
  await supabaseAdmin
    .from('users')
    .update({
      status: pelgrim.moet_actief_zijn_status,
      updated_at: new Date().toISOString()
    })
    .eq('id', pelgrim.user_id)
    .eq('organisatie_id', org.id)
}
```

#### Stap 5: Log Update
```typescript
await supabaseAdmin
  .from('pilgrim_status_updates_log')
  .insert({
    user_id: pelgrim.user_id,
    organisatie_id: org.id,
    oude_status: pelgrim.huidige_status,
    nieuwe_status: pelgrim.moet_actief_zijn_status,
    reden: `Cronjob update voor datum ${currentDateString}`,
    update_type: 'cronjob'
  })
```

**Belangrijke Details:**
- ✅ **Tijdzone:** Gebruikt `Europe/Amsterdam` tijdzone
- ✅ **Datum Format:** `YYYY-MM-DD` (ISO date string)
- ✅ **Logging:** Alle updates worden gelogd in `pilgrim_status_updates_log` tabel
- ❌ **Geen E-mail Verzending:** Er wordt geen e-mail verstuurd bij activatie

---

### 2.2 Supabase Edge Function (Alternatief)

**Bestand:** `supabase/functions/update-pilgrim-status/index.ts`

**Trigger:**
- Kan worden aangeroepen via Supabase Cron (pg_cron)
- Of handmatig via HTTP request

**Flow:**
- Zelfde logica als Next.js API route
- Gebruikt `get_pilgrims_with_trip_windows` database functie
- Update `users.status` voor pelgrims die update nodig hebben

**Configuratie:**
- `supabase/functions/update-pilgrim-status/config.toml` (indien aanwezig)

---

## 3. Status Update Mechanismen

### 3.1 Wanneer wordt Status geüpdatet?

#### A. Automatisch (Tijdgestuurd)
- **Cron Job:** Dagelijks om middernacht (of geconfigureerde tijd)
- **Trigger:** Wanneer trip data verandert (startdatum, einddatum, `toon_reisschema_dagen_voor_vertrek`, etc.)

#### B. Direct (Bij Actie)
- **Na Pelgrim Import:** Wordt `update_pilgrim_status_for_user()` aangeroepen
- **Na Handmatig Toevoegen:** Wordt `update_pilgrim_status_for_user()` aangeroepen
- **Bij Trip Update:** Database trigger `trip_dates_changed_update_pilgrim_status`

### 3.2 Status Bepaling Logica

**Formule:**
```
window_start = trip.startdatum - trip.toon_reisschema_dagen_voor_vertrek
window_end = trip.einddatum + trip.auto_deactiveer_pelgrims_dagen_na_reis

IF current_date BETWEEN window_start AND window_end THEN
  status = 'actief'
ELSE
  status = 'inactief'
END IF
```

**Multi-Trip Support:**
- Als pelgrim binnen window valt van **minstens één trip** → `'actief'`
- Als pelgrim buiten alle windows valt → `'inactief'`

---

## 4. E-mail Verzending Status

### 4.1 Analyse Resultaat

**❌ Geen Automatische E-mail Verzending bij Activatie**

**Bevindingen:**
- Geen e-mail logica in `app/api/cron/update-pilgrim-status/route.ts`
- Geen e-mail logica in `supabase/functions/update-pilgrim-status/index.ts`
- Geen e-mail logica in database triggers (`update_pilgrim_status_for_trip`)
- Geen e-mail logica in `update_pilgrim_status_for_user()` functie

**Conclusie:**
- Accounts worden geactiveerd/degeactiveerd op basis van datum
- **Geen welkomstmail** wordt verstuurd bij activatie
- **Geen notificatie** wordt verstuurd bij status wijziging
- Gebruikers moeten zelf inloggen om te zien of hun account actief is

---

## 5. Database Tabellen & Kolommen

### 5.1 `users` Tabel

**Status Kolom:**
- `status` (VARCHAR(20)): `'actief'` of `'inactief'`
- Wordt geüpdatet door cron job en triggers

**Logging:**
- `pilgrim_status_updates_log` tabel logt alle status wijzigingen
- Kolommen: `user_id`, `organisatie_id`, `oude_status`, `nieuwe_status`, `reden`, `update_type`

### 5.2 `trips` Tabel

**Relevante Kolommen:**
- `startdatum` (DATE): Startdatum van de reis
- `einddatum` (DATE): Einddatum van de reis
- `toon_reisschema_dagen_voor_vertrek` (INTEGER): Aantal dagen voor startdatum dat account actief wordt
- `auto_deactiveer_pelgrims_dagen_na_reis` (INTEGER): Aantal dagen na einddatum dat account inactief wordt

---

## 6. Herbruikbaarheid voor After-Booking Flow

### 6.1 ✅ Herbruikbaar: Database Functie

**Functie:** `update_pilgrim_status_for_user(p_user_id, p_organisatie_id)`

**Gebruik in After-Booking Flow:**
```typescript
// Na het aanmaken van user account en koppelen aan trip
await supabaseAdmin.rpc('update_pilgrim_status_for_user', {
  p_user_id: newUser.id,
  p_organisatie_id: organisationId
})
```

**Voordelen:**
- ✅ Bepaalt direct de juiste status op basis van huidige datum
- ✅ Werkt met multi-trip support
- ✅ Logt automatisch de status wijziging

### 6.2 ✅ Herbruikbaar: Cron Job

**Route:** `app/api/cron/update-pilgrim-status/route.ts`

**Gebruik:**
- Cron job draait al dagelijks
- Update automatisch alle pelgrims die status update nodig hebben
- **Geen extra configuratie nodig** voor nieuwe boekingen

**Voordelen:**
- ✅ Werkt automatisch voor alle pelgrims (inclusief nieuwe boekingen)
- ✅ Geen extra code nodig in After-Booking Flow

### 6.3 ⚠️ Aandachtspunt: Initial Status

**Huidige Flow:**
- Bij import/handmatig toevoegen: Account wordt aangemaakt met `status: 'actief'`
- Direct daarna: `update_pilgrim_status_for_user()` wordt aangeroepen
- Functie bepaalt op basis van datum of status `'actief'` of `'inactief'` moet zijn

**Voor After-Booking Flow:**
- **Optie A:** Maak account aan met `status: 'actief'`, roep `update_pilgrim_status_for_user()` aan
- **Optie B:** Maak account aan met `status: 'inactief'`, laat cron job activeren wanneer datum bereikt is

**Aanbeveling:**
- Gebruik **Optie A** voor consistentie met bestaande flow
- Roep `update_pilgrim_status_for_user()` direct aan na account creatie

---

## 7. Samenvatting

### 7.1 Activatie Mechanismen

1. **Cron Job (Dagelijks):**
   - Route: `app/api/cron/update-pilgrim-status/route.ts`
   - Gebruikt: `get_pilgrims_with_trip_windows()` database functie
   - Update: `users.status` voor alle pelgrims die update nodig hebben

2. **Database Trigger (Real-time):**
   - Trigger: `trip_dates_changed_update_pilgrim_status`
   - Functie: `update_pilgrim_status_for_trip()`
   - Trigger: Wanneer trip data verandert (startdatum, einddatum, `toon_reisschema_dagen_voor_vertrek`, etc.)

3. **Direct Call (Bij Actie):**
   - Functie: `update_pilgrim_status_for_user(p_user_id, p_organisatie_id)`
   - Gebruik: Na pelgrim import of handmatig toevoegen

### 7.2 Status Bepaling

**Formule:**
```
window_start = startdatum - toon_reisschema_dagen_voor_vertrek
window_end = einddatum + auto_deactiveer_pelgrims_dagen_na_reis

IF current_date BETWEEN window_start AND window_end THEN
  status = 'actief'
ELSE
  status = 'inactief'
END IF
```

### 7.3 E-mail Communicatie

- ❌ **Geen automatische e-mail verzending** bij activatie
- ❌ **Geen welkomstmail** bij status wijziging
- ❌ **Geen notificatie** bij activatie/deactivatie

### 7.4 Herbruikbaarheid

- ✅ **Database Functie:** `update_pilgrim_status_for_user()` kan direct worden aangeroepen
- ✅ **Cron Job:** Werkt automatisch voor alle pelgrims (inclusief nieuwe boekingen)
- ✅ **Trigger:** Werkt automatisch wanneer trip data verandert

---

## 8. Bestandsnamen Overzicht

### Database Functies
- `fix-get-pilgrims-with-trip-windows-ambiguous.sql` - Core functie voor status berekening
- `create-update-pilgrim-status-for-user-function.sql` - Helper functie voor directe status update
- `fix-trigger-deactivatie.sql` - Trigger functie voor trip updates

### Cron Jobs
- `app/api/cron/update-pilgrim-status/route.ts` - Next.js API route (Vercel Cron)
- `supabase/functions/update-pilgrim-status/index.ts` - Supabase Edge Function (alternatief)

### Database Triggers
- `backup_schema_v1_payments_completed.sql` (regel 4826) - Trigger definitie

---

## 9. Aanbevelingen voor After-Booking Flow

### 9.1 Account Aanmaak Flow

**Stap 1: Create Auth User**
```typescript
const { userId } = await fetch('/api/auth/create-user', {
  method: 'POST',
  body: JSON.stringify({ email: mainBooker.email })
})
```

**Stap 2: Create Public User**
```typescript
const { data: newUser } = await supabaseAdmin
  .from('users')
  .insert({
    auth_user_id: userId,
    email: mainBooker.email,
    role: ['pilgrim'],
    organisatie_id: organisationId,
    status: 'actief' // Initial status
  })
```

**Stap 3: Update Pilgrim Record**
```typescript
await supabaseAdmin
  .from('pilgrims')
  .update({ auth_user_id: userId })
  .eq('id', pilgrimId)
```

**Stap 4: Koppel aan Trip (via trip_pilgrims)**
```typescript
await supabaseAdmin
  .from('trip_pilgrims')
  .insert({
    trip_id: tripId,
    pilgrim_id: pilgrimId,
    booking_number: bookingNumber,
    // ...
  })
```

**Stap 5: Bepaal Correcte Status**
```typescript
// Roep database functie aan om status te bepalen op basis van datum
await supabaseAdmin.rpc('update_pilgrim_status_for_user', {
  p_user_id: newUser.id,
  p_organisatie_id: organisationId
})
```

### 9.2 E-mail Verzending (Optioneel)

**Als e-mail gewenst is bij activatie:**
- Voeg e-mail logica toe in cron job (bij status wijziging van `'inactief'` → `'actief'`)
- Of voeg e-mail logica toe in `update_pilgrim_status_for_user()` functie
- Gebruik bestaande `lib/email.ts` (Resend) voor e-mail verzending

**E-mail Template Suggestie:**
- Welkomstmail met login instructies
- Link naar reisschema (als account actief is)
- Tijdelijk wachtwoord (of "set password" link)

---

**Einde Analyse**

