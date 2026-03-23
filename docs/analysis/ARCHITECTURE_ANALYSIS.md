# Architectural Audit: Users & Pilgrims Flow

**Datum:** 2025-02-25  
**Doel:** Volledige analyse van Users en Pilgrims beheer in de codebase, met focus op Multi-Tenant (Multi-Organisatie) logica, ter voorbereiding op kritieke wijzigingen in de boekings-afhandeling RPC.

---

## 1. ERD Beschrijving (Entity Relationship Diagram)

### 1.1 Core Entities

```
┌─────────────────┐
│  auth.users     │  (Supabase Auth - Global)
│  - id (UUID)    │
│  - email        │  ← UNIQUE globally
│  - ...          │
└────────┬────────┘
         │
         │ 1:1 (via auth_user_id)
         │
┌────────▼────────┐
│  public.users   │  (Application Users - Multi-Org)
│  - id (UUID)    │
│  - auth_user_id │  ← UNIQUE globally (FK → auth.users)
│  - email        │  ← UNIQUE per organisatie
│  - organisatie_id│  ← Multi-tenant key
│  - role[]       │  ['admin'|'organisator'|'guide'|'pilgrim']
│  - status       │  ['actief'|'inactief'|'pending']
└────────┬────────┘
         │
         │ 1:N (via auth_user_id)
         │
┌────────▼────────┐
│  pilgrims       │  (Pilgrim Profiles - Multi-Org)
│  - id (UUID)    │
│  - auth_user_id │  ← NULLABLE (FK → auth.users, ON DELETE CASCADE)
│  - organisatie_id│  ← Multi-tenant key (NOT NULL)
│  - email        │  ← UNIQUE per organisatie
│  - voornaam     │
│  - achternaam   │
│  - ...          │
└────────┬────────┘
         │
         │ 1:N
         │
┌────────▼────────┐
│  booking_pilgrims│  (Booking-specific pilgrim data)
│  - id (UUID)     │
│  - booking_id   │  ← FK → bookings
│  - pilgrim_id   │  ← NULLABLE (FK → pilgrims, ON DELETE SET NULL)
│  - type         │  ['main'|'additional']
│  - first_name   │  (Snapshot at booking time)
│  - last_name    │  (Snapshot at booking time)
│  - email        │  (Snapshot)
└─────────────────┘
```

### 1.2 Relaties Samenvatting

| Relatie                         | Type | Constraint                            | Multi-Org Impact                                                                   |
| ------------------------------- | ---- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| `auth.users` → `public.users`   | 1:1  | `auth_user_id UNIQUE`                 | ✅ **Eén auth user kan meerdere public.users hebben** (verschillende organisaties) |
| `public.users` → `pilgrims`     | 1:N  | `auth_user_id` (nullable in pilgrims) | ✅ **Eén auth user kan meerdere pilgrims hebben** (verschillende organisaties)     |
| `pilgrims` → `booking_pilgrims` | 1:N  | `pilgrim_id` (nullable)               | ✅ **Pilgrim kan meerdere boekingen hebben**                                       |
| `organisaties` → `public.users` | 1:N  | `organisatie_id`                      | ✅ **Multi-tenant isolatie**                                                       |
| `organisaties` → `pilgrims`     | 1:N  | `organisatie_id`                      | ✅ **Multi-tenant isolatie**                                                       |

### 1.3 Kritieke Constraint: Email Uniekheid

**Multi-Org Model:**

- ❌ **GEEN** globale unique constraint op `email` in `public.users` of `pilgrims`
- ✅ **WEL** unique index op `(organisatie_id, lower(email))` in beide tabellen
- **Impact:** Eén e-mailadres kan **meerdere keren voorkomen** in de database, maar **niet binnen dezelfde organisatie**

**Voorbeeld:**

```
Organisatie A: jan@test.nl → public.users (id: 1, organisatie_id: A)
Organisatie B: jan@test.nl → public.users (id: 2, organisatie_id: B) ✅ TOEGESTAAN

Organisatie A: jan@test.nl → public.users (id: 1, organisatie_id: A)
Organisatie A: jan@test.nl → public.users (id: 3, organisatie_id: A) ❌ FOUT (unique constraint)
```

---

## 2. Creation Flows

### 2.1 Auth User Creation Flow

#### A. Via API Route (`/api/auth/create-user`)

**Locatie:** `app/api/auth/create-user/route.ts`

**Flow:**

1. **Input:** `{ email, password }`
2. **Check:** Bestaat `auth.users` record al? (via `listUsers()` met paginatie)
3. **Als nieuw:**
   - Maak `auth.users` record via `supabaseAdmin.auth.admin.createUser()`
   - Return `auth_user_id`
4. **Als bestaand:**
   - Return bestaande `auth_user_id`

**Belangrijk:**

- ✅ **Geen automatische `public.users` creatie** - dit gebeurt later
- ✅ **Email is globaal uniek** in `auth.users` (Supabase constraint)
- ⚠️ **Geen organisatie context** - auth user is organisatie-agnostisch

#### B. Via Admin Route (`/api/auth/create-admin`)

**Locatie:** `app/api/auth/create-admin/route.ts`

**Flow:**

1. Maak `auth.users` record
2. **Direct daarna:** Maak `public.users` record met `role: ['admin']`
3. **Admin users hebben GEEN `organisatie_id`** (kunnen alle organisaties zien)

#### C. Via Import (`/api/import/pilgrims`)

**Locatie:** `app/api/import/pilgrims/route.ts`

**Flow:**

1. Batch verwerking van Excel/CSV
2. Voor elke unieke email:
   - Check of `auth.users` bestaat
   - Als nieuw: Maak `auth.users` aan (regel 566)
   - Cache `email → auth_user_id` mapping
3. **Later:** Maak `public.users` en `pilgrims` records (batch)

---

### 2.2 Public Users Creation Flow

#### A. Bij Handmatig Aanmaken Pelgrim

**Locatie:** `lib/database.ts` - `pilgrimService.createWithUser()` (regel 4000)

**Flow:**

1. **Input:** `pilgrimData`, `password`, `authUserId`, `createdBy`, `status`
2. **Check:** Bestaat `public.users` al voor deze `(auth_user_id, organisatie_id)`?
   ```typescript
   const { data: existingUser } = await supabase
     .from('users')
     .select('*')
     .eq('auth_user_id', authUserId)
     .eq('organisatie_id', pilgrimData.organisatie_id)
     .maybeSingle();
   ```
3. **Als nieuw:**
   - Maak `public.users` record met:
     - `auth_user_id`: Van input
     - `email`: Van `pilgrimData.email`
     - `role`: `['pilgrim']`
     - `organisatie_id`: Van `pilgrimData.organisatie_id`
     - `status`: `'actief'` (default)
   - **Constraint check:** `unique_user_email_per_org` → Email moet uniek zijn binnen organisatie
4. **Als bestaand:**
   - Gebruik bestaande `public.users` record
5. **Daarna:** Maak `pilgrims` record met `auth_user_id`

**Belangrijk:**

- ✅ **Multi-org support:** Eén `auth_user_id` kan meerdere `public.users` records hebben (verschillende organisaties)
- ✅ **Email uniek per org:** `unique_user_email_per_org` index dwingt uniekheid af binnen organisatie
- ⚠️ **Geen database trigger:** Creatie gebeurt via applicatie code, niet automatisch

#### B. Bij Import Pelgrims

**Locatie:** `app/api/import/pilgrims/route.ts` (regel 633-672)

**Flow:**

1. Batch verwerking na `auth.users` creatie
2. Voor elke pelgrim:
   - Maak `public.users` record (batch insert)
   - Maak `pilgrims` record (batch insert)
3. **Constraint handling:** Duplicate email errors worden afgevangen en getoond aan gebruiker

#### C. Bij Aanmaken Organisator/Guide

**Locatie:** `lib/database.ts` - `organisatorService.createWithUser()` / `guideService.createWithUser()`

**Flow:**

- **Zelfde logica** als `pilgrimService.createWithUser()`
- **Verschil:** `role: ['organisator']` of `role: ['guide']`

---

### 2.3 Pilgrim Creation Flow

#### A. Handmatig (via Dashboard)

**Locatie:** `app/dashboard/organisator/pelgrims/nieuw/page.tsx`

**Flow:**

1. Organisator vult formulier in
2. **API call:** `POST /api/pilgrims`
3. **Backend:** `pilgrimService.createWithUser()`
   - Maak/check `auth.users`
   - Maak/check `public.users`
   - Maak `pilgrims` record

#### B. Via Import

**Locatie:** `app/api/import/pilgrims/route.ts`

**Flow:**

1. Batch verwerking
2. Voor elke rij:
   - Maak/check `auth.users`
   - Maak `public.users` (batch)
   - Maak `pilgrims` (batch)

#### C. Via Booking Flow (Huidige Implementatie)

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Flow:**

1. **Trigger:** Na betaling → gebruiker vult completion formulier in
2. **RPC:** `rpc_complete_booking_with_pilgrims()`
3. **Pilgrim creatie:**
   ```sql
   INSERT INTO public.pilgrims (
       organisatie_id,
       voornaam,
       achternaam,
       email,
       ...
   ) VALUES (...)
   ON CONFLICT (organisatie_id, lower(email)) DO UPDATE SET ...
   ```
4. **Belangrijk:**
   - ❌ **GEEN `auth.users` creatie** in deze RPC
   - ❌ **GEEN `public.users` creatie** in deze RPC
   - ✅ **Alleen `pilgrims` record** wordt aangemaakt/geupdate
   - ⚠️ **`auth_user_id` blijft NULL** in `pilgrims` record

**Probleem:**

- Pelgrims aangemaakt via booking flow hebben **geen account** (geen login mogelijk)
- Ze kunnen niet inloggen in de app
- Ze kunnen hun profiel niet beheren

---

## 3. Constraint Analyse

### 3.1 Database Constraints

#### A. `auth.users` (Supabase Auth)

- ✅ **Email is globaal uniek** (Supabase constraint)
- ✅ **Geen organisatie context** (auth is organisatie-agnostisch)

#### B. `public.users`

**Constraints:**

```sql
-- Primary Key
PRIMARY KEY (id)

-- Foreign Keys
auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE
organisatie_id UUID REFERENCES organisaties(id) ON DELETE CASCADE

-- Unique Indexes
CREATE UNIQUE INDEX unique_user_email_per_org
ON public.users (organisatie_id, lower(email));

-- Check Constraints
role TEXT NOT NULL CHECK (role IN ('admin', 'organisator', 'guide', 'pilgrim'))
status TEXT NOT NULL CHECK (status IN ('actief', 'inactief', 'pending'))
```

**Belangrijk:**

- ✅ **`auth_user_id` is UNIQUE** → Eén auth user kan maar **één** `public.users` record hebben per organisatie
- ✅ **Email is uniek per organisatie** → `unique_user_email_per_org` index
- ⚠️ **Geen globale email unique** → Eén email kan in meerdere organisaties voorkomen

#### C. `pilgrims`

**Constraints:**

```sql
-- Primary Key
PRIMARY KEY (id)

-- Foreign Keys
auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE  -- NULLABLE
organisatie_id UUID NOT NULL REFERENCES organisaties(id) ON DELETE CASCADE

-- Unique Indexes
CREATE UNIQUE INDEX unique_pilgrim_email_per_org
ON public.pilgrims (organisatie_id, lower(email));

-- Check Constraints
geslacht TEXT CHECK (geslacht IN ('man', 'vrouw'))
accountstatus TEXT CHECK (accountstatus IN ('Actief', 'Inactief'))
verificatiestatus_documenten TEXT CHECK (verificatiestatus_documenten IN ('Compleet', 'Incompleet'))
```

**Belangrijk:**

- ✅ **`auth_user_id` is NULLABLE** → Pelgrim kan zonder account bestaan
- ✅ **Email is uniek per organisatie** → `unique_pilgrim_email_per_org` index
- ⚠️ **Geen directe relatie met `public.users`** → Relatie is via `auth_user_id` (indirect)

#### D. `booking_pilgrims`

**Constraints:**

```sql
-- Primary Key
PRIMARY KEY (id)

-- Foreign Keys
booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE
pilgrim_id UUID REFERENCES pilgrims(id) ON DELETE SET NULL  -- NULLABLE

-- Check Constraints
type TEXT NOT NULL CHECK (type IN ('main', 'additional'))
```

**Belangrijk:**

- ✅ **`pilgrim_id` is NULLABLE** → Booking kan bestaan zonder gekoppelde pelgrim (tijdelijk)
- ⚠️ **Geen unique constraint** → Meerdere `booking_pilgrims` kunnen naarzelfde `pilgrim_id` verwijzen

---

### 3.2 Multi-Org Logica Constraints

#### Scenario: Eén Email, Meerdere Organisaties

**Vraag:** Kan persoon X (email: `jan@test.nl`) boeken bij Organisatie A én bij Organisatie B?

**Antwoord:** ✅ **JA, maar met nuances:**

1. **`auth.users`:**
   - ✅ **Eén record** voor `jan@test.nl` (globale unique)
   - ✅ **Kan gebruikt worden** door beide organisaties

2. **`public.users`:**
   - ✅ **Twee records** mogelijk:
     - `{ id: 1, auth_user_id: 'xxx', email: 'jan@test.nl', organisatie_id: 'A' }`
     - `{ id: 2, auth_user_id: 'xxx', email: 'jan@test.nl', organisatie_id: 'B' }`
   - ✅ **Constraint:** `unique_user_email_per_org` → Email uniek per organisatie
   - ✅ **Constraint:** `auth_user_id UNIQUE` → Maar dit is **per record**, niet globaal

3. **`pilgrims`:**
   - ✅ **Twee records** mogelijk:
     - `{ id: 1, auth_user_id: 'xxx', email: 'jan@test.nl', organisatie_id: 'A' }`
     - `{ id: 2, auth_user_id: 'xxx', email: 'jan@test.nl', organisatie_id: 'B' }`
   - ✅ **Constraint:** `unique_pilgrim_email_per_org` → Email uniek per organisatie
   - ✅ **Constraint:** `auth_user_id` is NULLABLE → Kan ook zonder account

**Conclusie:**

- ✅ **Multi-org is volledig ondersteund** via `organisatie_id` isolatie
- ✅ **Eén email kan in meerdere organisaties voorkomen**
- ✅ **Eén `auth_user_id` kan meerdere `public.users` en `pilgrims` records hebben**

---

## 4. Risico Analyse

### 4.1 Huidige Problemen in Booking Flow

#### ❌ Probleem 1: Geen Automatische User Creatie

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Probleem:**

- `rpc_complete_booking_with_pilgrims` maakt **geen** `auth.users` aan
- `rpc_complete_booking_with_pilgrims` maakt **geen** `public.users` aan
- **Resultaat:** Pelgrims hebben geen account, kunnen niet inloggen

**Impact:**

- ❌ Pelgrims kunnen niet inloggen in de app
- ❌ Pelgrims kunnen hun profiel niet beheren
- ❌ Organisatoren kunnen pelgrims niet uitnodigen (geen account)

**Risico Niveau:** 🔴 **HOOG**

#### ❌ Probleem 2: `auth_user_id` Blijft NULL

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql` (regel 157-211)

**Probleem:**

- `INSERT INTO public.pilgrims` bevat **geen** `auth_user_id` kolom
- **Resultaat:** `pilgrims.auth_user_id` blijft `NULL`

**Impact:**

- ❌ Geen koppeling tussen `pilgrims` en `auth.users`
- ❌ Geen koppeling tussen `pilgrims` en `public.users`
- ❌ RLS policies die `auth_user_id = auth.uid()` checken werken niet

**Risico Niveau:** 🔴 **HOOG**

#### ⚠️ Probleem 3: Email Generatie voor Co-Travelers

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql` (regel 147-153)

**Probleem:**

- Co-travelers krijgen dummy email: `booking-{number}-{index}@temp.rihlaah.com`
- **Resultaat:** Dummy emails in `pilgrims` tabel

**Impact:**

- ⚠️ Dummy emails kunnen conflicteren met echte emails (als iemand per ongeluk `booking-123-1@temp.rihlaah.com` gebruikt)
- ⚠️ Email validatie/logica moet rekening houden met dummy emails

**Risico Niveau:** 🟡 **MEDIUM**

---

### 4.2 Risico's bij Nieuwe Implementatie

#### 🔴 Risico 1: Duplicate Email Conflicts

**Scenario:**

- Pelgrim boekt bij Organisatie A met email `jan@test.nl`
- Pelgrim boekt later bij Organisatie B met email `jan@test.nl`
- Beide boekingen proberen `auth.users` aan te maken voor `jan@test.nl`

**Impact:**

- ✅ **Geen probleem:** `auth.users` creatie faalt niet (gebruikt bestaande)
- ⚠️ **Mogelijk probleem:** `public.users` creatie kan falen als email al bestaat binnen organisatie (maar dit is correct gedrag)

**Mitigatie:**

- ✅ Check of `auth.users` bestaat voordat je aanmaakt
- ✅ Check of `public.users` bestaat voor `(auth_user_id, organisatie_id)` voordat je aanmaakt
- ✅ Gebruik `ON CONFLICT` of `UPSERT` logica waar mogelijk

#### 🔴 Risico 2: Transaction Rollback bij User Creatie Falen

**Scenario:**

- `rpc_complete_booking_with_pilgrims` start transaction
- Maakt `pilgrims` record aan
- Probeert `auth.users` aan te maken → **FAALT** (bijv. network error)
- Transaction rollback → `pilgrims` record wordt verwijderd

**Impact:**

- ❌ **Data verlies:** Pelgrim data gaat verloren
- ❌ **Inconsistente staat:** Booking blijft in "pending" staat

**Mitigatie:**

- ✅ **Optie A:** Maak `auth.users` en `public.users` **voor** de transaction
- ✅ **Optie B:** Maak `auth.users` en `public.users` **buiten** de transaction (met retry logic)
- ✅ **Optie C:** Gebruik savepoints in transaction voor partial rollback

#### 🟡 Risico 3: Multi-Org Email Conflicts

**Scenario:**

- Pelgrim boekt bij Organisatie A met email `jan@test.nl`
- Pelgrim heeft al account bij Organisatie B met email `jan@test.nl`
- Beide organisaties proberen `public.users` aan te maken

**Impact:**

- ✅ **Geen probleem:** `unique_user_email_per_org` zorgt dat email uniek is per organisatie
- ⚠️ **Mogelijk probleem:** Als `auth_user_id` al bestaat voor Organisatie B, moet je bestaande `public.users` gebruiken voor Organisatie A

**Mitigatie:**

- ✅ Check of `public.users` bestaat voor `(auth_user_id, organisatie_id)` voordat je aanmaakt
- ✅ Gebruik bestaande `public.users` record als deze al bestaat

#### 🟡 Risico 4: Dummy Email Conflicts

**Scenario:**

- Co-traveler krijgt dummy email `booking-123-1@temp.rihlaah.com`
- Later boekt iemand anders met echte email `booking-123-1@temp.rihlaah.com`

**Impact:**

- ⚠️ **Conflict:** `unique_pilgrim_email_per_org` kan falen
- ⚠️ **Data corruptie:** Verkeerde pelgrim krijgt data

**Mitigatie:**

- ✅ **Optie A:** Gebruik UUID in dummy email: `booking-{uuid}@temp.rihlaah.com`
- ✅ **Optie B:** Gebruik `NULL` email voor co-travelers (maar dit breekt unique constraint)
- ✅ **Optie C:** Gebruik `booking-{booking_id}-{pilgrim_index}@temp.rihlaah.com` (meer uniek)

---

### 4.3 Aanbevelingen voor Nieuwe Implementatie

#### ✅ Aanbeveling 1: User Creatie in RPC

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Wijziging:**

1. **Voor elke pelgrim:**
   - Check of `auth.users` bestaat (via email)
   - Als nieuw: Maak `auth.users` aan (via `pg_net` of external API call)
   - Check of `public.users` bestaat voor `(auth_user_id, organisatie_id)`
   - Als nieuw: Maak `public.users` aan
2. **Update `pilgrims` record:**
   - Zet `auth_user_id` in `pilgrims` record

**Probleem:**

- ❌ **RPC kan geen `auth.users` aanmaken** (Supabase Auth API is niet beschikbaar in PostgreSQL)
- ✅ **Oplossing:** Maak `auth.users` en `public.users` **voor** de RPC call (in Edge Function of API route)

#### ✅ Aanbeveling 2: Pre-Create Users in Edge Function

**Locatie:** `supabase/functions/booking-complete/index.ts` (of nieuwe API route)

**Wijziging:**

1. **Voor RPC call:**
   - Voor elke pelgrim met email:
     - Maak/check `auth.users` (via `supabaseAdmin.auth.admin.createUser()`)
     - Maak/check `public.users` (via `supabaseAdmin.from('users').upsert()`)
   - Verzamel `auth_user_id` voor elke pelgrim
2. **RPC call:**
   - Geef `auth_user_id` mee in `p_pilgrims_data` JSONB
   - RPC zet `auth_user_id` in `pilgrims` record

**Voordelen:**

- ✅ **Separation of concerns:** Auth logica blijft in applicatie laag
- ✅ **Betere error handling:** Network errors kunnen worden afgevangen
- ✅ **Transaction safety:** RPC transaction blijft klein

#### ✅ Aanbeveling 3: Email Uniekheid Garanderen

**Locatie:** `migrations/20250225_rpc_complete_booking_with_pilgrims.sql`

**Wijziging:**

- Gebruik UUID in dummy emails: `booking-{uuid}@temp.rihlaah.com`
- Of: Gebruik `booking-{booking_id}-{booking_pilgrim_id}@temp.rihlaah.com`

**Voordelen:**

- ✅ **Geen conflicts:** UUID is globaal uniek
- ✅ **Traceerbaar:** Email bevat booking en pilgrim ID

#### ✅ Aanbeveling 4: Rollback Strategy

**Locatie:** Nieuwe implementatie

**Wijziging:**

- Als `auth.users` of `public.users` creatie faalt:
  - **Optie A:** Rollback hele booking (niet aanbevolen)
  - **Optie B:** Maak `pilgrims` record zonder `auth_user_id`, markeer als "pending user creation"
  - **Optie C:** Retry user creatie later (background job)

**Aanbeveling:** **Optie B** - Maak pelgrim aan zonder account, markeer voor later user creatie

---

## 5. Samenvatting

### 5.1 Huidige Staat

| Aspect                  | Status          | Opmerking                                                   |
| ----------------------- | --------------- | ----------------------------------------------------------- |
| **Multi-Org Support**   | ✅ **GOED**     | Email uniek per organisatie, geen globale constraints       |
| **Auth User Creatie**   | ⚠️ **PARTIEEL** | Alleen via API routes, niet in booking RPC                  |
| **Public User Creatie** | ⚠️ **PARTIEEL** | Alleen via service methods, niet in booking RPC             |
| **Pilgrim Creatie**     | ✅ **GOED**     | Werkt in booking RPC, maar zonder `auth_user_id`            |
| **Email Uniekheid**     | ✅ **GOED**     | Per organisatie, geen globale conflicts                     |
| **Transaction Safety**  | ⚠️ **RISICO**   | Geen user creatie in transaction = mogelijke inconsistentie |

### 5.2 Kritieke Gaps

1. ❌ **Geen automatische user creatie in booking flow**
2. ❌ **`auth_user_id` blijft NULL in `pilgrims` na booking completion**
3. ❌ **Geen koppeling tussen `pilgrims` en `public.users` in booking flow**
4. ⚠️ **Dummy emails kunnen conflicteren met echte emails**

### 5.3 Aanbevolen Acties

1. ✅ **Implementeer user creatie in booking completion flow**
   - Maak `auth.users` voor elke pelgrim met email
   - Maak `public.users` voor elke pelgrim met email
   - Update `pilgrims.auth_user_id` na creatie

2. ✅ **Gebruik Edge Function of API route voor user creatie**
   - RPC kan geen `auth.users` aanmaken (Supabase Auth API niet beschikbaar)
   - Maak users **voor** RPC call, geef `auth_user_id` mee

3. ✅ **Verbeter dummy email generatie**
   - Gebruik UUID of booking/pilgrim ID in dummy emails
   - Voorkom conflicts met echte emails

4. ✅ **Implementeer rollback strategy**
   - Als user creatie faalt, maak pelgrim aan zonder account
   - Markeer voor later user creatie (background job)

---

## 6. Appendix: Code References

### 6.1 Belangrijke Bestanden

- **User Creatie:**
  - `app/api/auth/create-user/route.ts` - Auth user creatie
  - `app/api/auth/create-admin/route.ts` - Admin user creatie
  - `lib/database.ts` - `pilgrimService.createWithUser()` - Pilgrim + user creatie

- **Booking Flow:**
  - `migrations/20250225_rpc_complete_booking_with_pilgrims.sql` - Booking completion RPC
  - `supabase/functions/booking-complete/index.ts` - Booking completion Edge Function
  - `app/booking/complete-profile/CompleteProfileForm.tsx` - Frontend completion form

- **Database Schema:**
  - `database-schema.sql` - Users tabel definitie
  - `create-pilgrims-table.sql` - Pilgrims tabel definitie
  - `create-unique-email-per-org-indexes.sql` - Email unique constraints

- **Types:**
  - `lib/types.ts` - TypeScript interfaces voor `User` en `Pilgrim`

### 6.2 Belangrijke Constraints

```sql
-- Users: Email uniek per organisatie
CREATE UNIQUE INDEX unique_user_email_per_org
ON public.users (organisatie_id, lower(email));

-- Pilgrims: Email uniek per organisatie
CREATE UNIQUE INDEX unique_pilgrim_email_per_org
ON public.pilgrims (organisatie_id, lower(email));

-- Users: Auth user ID uniek (per record)
ALTER TABLE public.users
ADD CONSTRAINT users_auth_user_id_key UNIQUE (auth_user_id);
```

---

**Einde van Analyse**
