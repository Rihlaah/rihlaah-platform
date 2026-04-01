# Technische Analyse: Pelgrim Import & Handmatig Toevoegen Flow

## 📋 Overzicht

Deze analyse documenteert hoe accounts worden aangemaakt en hoe de database wordt gesynchroniseerd in de bestaande "Pelgrim Import" en "Handmatig Toevoegen" flows. Dit is cruciaal voor het bouwen van de "After-Booking Flow".

---

## 1. Frontend (UI & Triggers)

### 1.1 Excel Import Component

**Bestand:** `components/ui/PilgrimImportModal.tsx`

**Trigger:**

- Gebruiker upload Excel bestand via modal
- API call naar `/api/import/pilgrims` (POST)

**Code Snippet:**

```typescript
const handleImport = async () => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('tripId', tripId);
  formData.append('organisatieId', organisatieId);

  const response = await fetch('/api/import/pilgrims', {
    method: 'POST',
    body: formData,
  });
};
```

### 1.2 Handmatig Toevoegen Component

**Bestand:** `app/dashboard/organisator/pelgrims/nieuw/page.tsx`

**Trigger:**

- Formulier submit op `/dashboard/organisator/pelgrims/nieuw`
- API call naar `/api/pilgrims` (waarschijnlijk, of direct via `pilgrimService.createWithUser()`)

**Belangrijk:**

- Formulier bevat alle pelgrim velden
- Gebruikt `pilgrimService.createWithUser()` voor account creatie

---

## 2. Backend (API & Auth)

### 2.1 Excel Import API Route

**Bestand:** `app/api/import/pilgrims/route.ts`

**Flow Stappen:**

#### Stap 1: Parse Excel

- Leest Excel bestand met `XLSX` library
- Valideert alle rijen voordat database wijzigingen worden gemaakt

#### Stap 2: Pre-fetch Existing Data

- Haalt bestaande `public.users` op (via email lookup)
- Haalt bestaande `pilgrims` op (via email lookup)
- Categoriseert emails in:
  - `emailsNeedingAuthUsers`: Nieuwe emails die auth.users nodig hebben
  - `authUserIdsNeedingUserRecords`: Auth users die public.users records nodig hebben
  - `authUserIdsNeedingPilgrimRecords`: Auth users die pilgrims records nodig hebben

#### Stap 3: Create Auth Users (Batch)

**Code Snippet (regel 566-612):**

```typescript
const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
  email,
  password: 'TempPassword123!',
  email_confirm: true,
});
```

**Belangrijke Details:**

- ✅ **Wachtwoord:** Hardcoded tijdelijk wachtwoord `'TempPassword123!'`
- ✅ **Email Confirmatie:** `email_confirm: true` (geen e-mail verificatie nodig)
- ✅ **Duplicate Handling:** Als user al bestaat, wordt bestaande `auth_user_id` gebruikt
- ✅ **Batch Processing:** Verwerkt meerdere users in batches voor performance

**Geen E-mail Verzending:**

- ❌ **Geen welkomstmail wordt automatisch verstuurd**
- ❌ **Geen "set password" link wordt verstuurd**
- De gebruiker moet later handmatig inloggen met het tijdelijke wachtwoord

#### Stap 4: Create Public Users (Batch)

**Code Snippet (regel 633-672):**

```typescript
const userRecordsToCreate = authUserIdsNeedingUserRecords.map(({ authUserId, email, row }) => ({
  auth_user_id: authUserId,
  email,
  voornaam: row.voornaam,
  achternaam: row.achternaam,
  role: ['pilgrim'],
  organisatie_id: organisatieId,
  status: 'actief',
  created_by: createdBy || null,
}));

const { data: newUsers, error: userBatchError } = await supabaseAdmin
  .from('users')
  .insert(userRecordsToCreate)
  .select('id, auth_user_id, email');
```

**Belangrijke Details:**

- ✅ **Status:** Standaard `'actief'`
- ✅ **Role:** `['pilgrim']`
- ✅ **Multi-Org Support:** `organisatie_id` wordt expliciet gezet
- ✅ **Constraint:** `unique_user_email_per_org` dwingt uniekheid af binnen organisatie

#### Stap 5: Create Pilgrim Records (Batch)

**Code Snippet (regel 690-714):**

```typescript
const pilgrimRecordsToCreate = authUserIdsNeedingPilgrimRecords.map(({ authUserId, row }) => ({
  auth_user_id: authUserId,
  voornaam: row.voornaam,
  achternaam: row.achternaam,
  geboortedatum: excelDateToJSDate(row.geboortedatum),
  // ... andere velden
  email: row.email,
  organisatie_id: organisatieId,
}));

const { data: newPilgrims, error: pilgrimBatchError } = await supabaseAdmin
  .from('pilgrims')
  .insert(pilgrimRecordsToCreate)
  .select('id, auth_user_id, email');
```

**Belangrijke Details:**

- ✅ **Auth User ID Koppeling:** `auth_user_id` wordt direct gezet bij insert
- ✅ **Geen Status Kolom:** Er is geen `account_status` of `is_active` kolom in `pilgrims` tabel
- ✅ **Status Management:** Status wordt beheerd via `users.status` (niet `pilgrims.status`)

---

### 2.2 Handmatig Toevoegen API

**Bestand:** `lib/database.ts` - `pilgrimService.createWithUser()`

**Functie Signature:**

```typescript
async createWithUser(
  pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>,
  password: string,
  authUserId: string,
  createdBy?: string,
  status?: 'actief' | 'inactief'
)
```

**Flow:**

#### Stap 1: Check Existing User

**Code Snippet (regel 4005-4010):**

```typescript
const { data: existingUser } = await supabase
  .from('users')
  .select('*')
  .eq('auth_user_id', authUserId)
  .eq('organisatie_id', pilgrimData.organisatie_id)
  .maybeSingle();
```

#### Stap 2: Create Public User (als nieuw)

**Code Snippet (regel 4022-4037):**

```typescript
const { data: newUserData, error: userError } = await supabase
  .from('users')
  .insert({
    auth_user_id: authUserId,
    email: pilgrimData.email,
    voornaam: pilgrimData.voornaam,
    achternaam: pilgrimData.achternaam,
    role: ['pilgrim'],
    organisatie_id: pilgrimData.organisatie_id,
    status: status || 'actief',
    created_by: createdBy || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
  .select()
  .single();
```

#### Stap 3: Create Pilgrim Record

**Code Snippet (regel 4061-4070):**

```typescript
const { data: pilgrimRecord, error: pilgrimError } = await supabase
  .from('pilgrims')
  .insert({
    ...pilgrimData,
    auth_user_id: authUserId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
  .select()
  .single();
```

**Belangrijke Details:**

- ✅ **Rollback Logic:** Als pilgrim creatie faalt, wordt `public.users` record verwijderd (regel 4077-4096)
- ✅ **Auth User ID:** Wordt direct gezet bij insert
- ✅ **Status:** Wordt beheerd via `users.status`, niet `pilgrims.status`

---

### 2.3 Auth User Creation Helper

**Bestand:** `app/api/auth/create-user/route.ts`

**Functie:** Standalone helper voor het aanmaken van auth users

**Code Snippet (regel 68-72):**

```typescript
const { data, error } = await supabaseAdmin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});
```

**Belangrijke Details:**

- ✅ **Password:** Wordt als parameter doorgegeven (standaard `'TempPassword123!'`)
- ✅ **Email Confirm:** `email_confirm: true`
- ✅ **Duplicate Handling:** Checkt eerst of user al bestaat via `listUsers()` met paginatie

---

## 3. Database Synchronisatie

### 3.1 Auth User → Public User Koppeling

**Tabel:** `public.users`

**Kolommen:**

- `auth_user_id` (UUID, FK naar `auth.users.id`)
- `email` (TEXT, uniek per organisatie via `unique_user_email_per_org`)
- `organisatie_id` (UUID)
- `status` ('actief' | 'inactief')
- `role` (TEXT[], bijv. `['pilgrim']`)

**Constraint:**

- `unique_user_email_per_org`: Email moet uniek zijn binnen organisatie
- Multi-org support: Eén `auth_user_id` kan meerdere `public.users` records hebben (verschillende organisaties)

### 3.2 Auth User → Pilgrim Koppeling

**Tabel:** `public.pilgrims`

**Kolommen:**

- `auth_user_id` (UUID, FK naar `auth.users.id`, nullable)
- `email` (TEXT, uniek per organisatie via `unique_pilgrim_email_per_org`)
- `organisatie_id` (UUID)

**Belangrijk:**

- ✅ **Auth User ID wordt direct gezet bij insert** (niet via update later)
- ❌ **Geen `account_status` of `is_active` kolom** in `pilgrims` tabel
- ✅ **Status wordt beheerd via `users.status`** (niet `pilgrims.status`)

### 3.3 Database Triggers

**Geen automatische triggers gevonden:**

- ❌ Geen trigger die automatisch `public.users` aanmaakt bij `auth.users` creatie
- ❌ Geen trigger die `auth_user_id` terugschrijft naar `pilgrims`
- ✅ **Alles gebeurt via applicatie code** (expliciete controle)

---

## 4. Communicatie (E-mail)

### 4.1 E-mail Verzending Status

**Resultaat van Analyse:**

- ❌ **Geen automatische e-mail verzending** tijdens import
- ❌ **Geen welkomstmail** wordt verstuurd
- ❌ **Geen "set password" link** wordt verstuurd
- ❌ **Geen uitnodigingsmail** wordt verstuurd

**Bevindingen:**

- Geen `resend`, `nodemailer`, of andere e-mail library imports gevonden in import route
- Geen e-mail verzending logica in `pilgrimService.createWithUser()`
- Geen e-mail verzending logica in `app/api/auth/create-user/route.ts`

**Conclusie:**

- Accounts worden aangemaakt met tijdelijk wachtwoord
- Gebruikers moeten handmatig inloggen met `'TempPassword123!'`
- Geen automatische communicatie naar gebruiker

---

## 5. Herbruikbare Functies voor After-Booking Flow

### 5.1 ✅ Herbruikbaar: Auth User Creation

**Functie:** `app/api/auth/create-user/route.ts`

**Gebruik:**

```typescript
// In after-booking flow
const response = await fetch('/api/auth/create-user', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: pilgrim.email,
    password: 'TempPassword123!', // Of genereer random password
  }),
});

const { userId, wasAlreadyCreated } = await response.json();
```

**Voordelen:**

- ✅ Duplicate handling ingebouwd
- ✅ Paginatie support voor `listUsers()`
- ✅ Error handling

### 5.2 ✅ Herbruikbaar: Public User Creation Pattern

**Pattern uit `pilgrimService.createWithUser()`:**

```typescript
// 1. Check existing
const { data: existingUser } = await supabase
  .from('users')
  .select('*')
  .eq('auth_user_id', authUserId)
  .eq('organisatie_id', organisatieId)
  .maybeSingle();

// 2. Create if not exists
if (!existingUser) {
  const { data: newUser } = await supabase
    .from('users')
    .insert({
      auth_user_id: authUserId,
      email: pilgrim.email,
      voornaam: pilgrim.voornaam,
      achternaam: pilgrim.achternaam,
      role: ['pilgrim'],
      organisatie_id: organisatieId,
      status: 'actief',
    })
    .select()
    .single();
}
```

**Voordelen:**

- ✅ Multi-org support
- ✅ Duplicate handling
- ✅ Consistent met bestaande flow

### 5.3 ✅ Herbruikbaar: Pilgrim Update Pattern

**Pattern uit import flow:**

```typescript
// Update pilgrims record met auth_user_id
await supabase.from('pilgrims').update({ auth_user_id: authUserId }).eq('id', pilgrimId);
```

**Of bij insert (zoals in import):**

```typescript
await supabase.from('pilgrims').insert({
  ...pilgrimData,
  auth_user_id: authUserId,
});
```

---

## 6. Aanbevelingen voor After-Booking Flow

### 6.1 Account Aanmaak Flow

**Stap 1: Create Auth User**

```typescript
// Gebruik bestaande helper
const { userId } = await fetch('/api/auth/create-user', {
  method: 'POST',
  body: JSON.stringify({ email: mainBooker.email }),
});
```

**Stap 2: Create Public User**

```typescript
// Gebruik pattern uit createWithUser
const { data: newUser } = await supabaseAdmin.from('users').insert({
  auth_user_id: userId,
  email: mainBooker.email,
  voornaam: mainBooker.first_name,
  achternaam: mainBooker.last_name,
  role: ['pilgrim'],
  organisatie_id: organisationId,
  status: 'actief',
});
```

**Stap 3: Update Pilgrim Record**

```typescript
// Update booking_pilgrims → pilgrims link
await supabaseAdmin.from('pilgrims').update({ auth_user_id: userId }).eq('id', pilgrimId);
```

### 6.2 E-mail Verzending (Optioneel)

**Als e-mail gewenst is:**

- Gebruik bestaande `lib/email.ts` (Resend)
- Stuur welkomstmail met tijdelijke wachtwoord
- Of stuur "set password" link via Supabase Auth

### 6.3 Status Management

**Belangrijk:**

- ✅ Gebruik `users.status` (niet `pilgrims.status`)
- ✅ Standaard waarde: `'actief'`
- ✅ Geen extra `account_status` kolom nodig

---

## 7. Samenvatting

### 7.1 Account Aanmaak Proces

1. **Auth User:** `supabaseAdmin.auth.admin.createUser()` met tijdelijk wachtwoord
2. **Public User:** Insert in `public.users` met `auth_user_id`, `role: ['pilgrim']`, `status: 'actief'`
3. **Pilgrim:** Insert/Update in `public.pilgrims` met `auth_user_id`

### 7.2 Database Synchronisatie

- ✅ `auth_user_id` wordt direct gezet bij insert (niet via update later)
- ✅ Status wordt beheerd via `users.status` (niet `pilgrims.status`)
- ✅ Multi-org support via `organisatie_id` in `users` en `pilgrims`

### 7.3 E-mail Communicatie

- ❌ Geen automatische e-mail verzending
- ❌ Geen welkomstmail
- ❌ Geen "set password" link

### 7.4 Herbruikbare Code

- ✅ `/api/auth/create-user` voor auth user creatie
- ✅ `pilgrimService.createWithUser()` pattern voor public user + pilgrim creatie
- ✅ Batch processing pattern uit import flow (voor meerdere pelgrims)

---

## 8. Bestandsnamen Overzicht

### Frontend

- `components/ui/PilgrimImportModal.tsx` - Excel upload modal
- `app/dashboard/organisator/pelgrims/nieuw/page.tsx` - Handmatig toevoegen formulier

### Backend

- `app/api/import/pilgrims/route.ts` - Excel import API
- `app/api/auth/create-user/route.ts` - Auth user creation helper
- `lib/database.ts` - `pilgrimService.createWithUser()` functie

### Database

- `public.users` - User records met `auth_user_id` koppeling
- `public.pilgrims` - Pilgrim records met `auth_user_id` koppeling

---

**Einde Analyse**
