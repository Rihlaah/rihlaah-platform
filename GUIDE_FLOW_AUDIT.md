# Guide Creation Flow & Auth Architecture Audit

**Datum:** 2025-01-XX  
**Doel:** Analyse van de huidige guide creation flow ter voorbereiding op refactoring naar e-mail activatie flow.

---

## 1. Waar wordt de guide aangemaakt?

### 1.1 Frontend Entry Point

**Bestand:** `app/dashboard/organisator/begeleiders/nieuw/page.tsx`

**Functie:** `handleSubmit` (regel 118-214)

**Flow:**

1. **Regel 136:** Hardcoded wachtwoord: `const temporaryPassword = 'TempPassword123!'`
2. **Regel 139-148:** Aanroep naar `/api/auth/create-user` met email en hardcoded password
3. **Regel 155:** Ontvangt `userId` van de API response
4. **Regel 184:** Aanroep naar `guideService.createWithUser()` met de `userId`

**Code Snippet:**

```typescript
// Regel 136
const temporaryPassword = 'TempPassword123!';

// Regel 139-148
const response = await fetch('/api/auth/create-user', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    email: formData.email,
    password: temporaryPassword,
  }),
});

const { userId } = await response.json();

// Regel 184
const guideResult = await guideService.createWithUser(
  user.organisatie_id,
  formData,
  userId,
  user.id,
);
```

---

### 1.2 Auth User Creation API

**Bestand:** `app/api/auth/create-user/route.ts`

**Functie:** `POST` handler (regel 4-143)

**Functionaliteit:**

- **Regel 6:** Default password: `'TempPassword123!'` (als parameter niet wordt meegegeven)
- **Regel 15-25:** Gebruikt `supabaseAdmin` (Service Role Key) om auth users aan te maken
- **Regel 29-65:** Checkt eerst of user al bestaat in `auth.users` (met paginatie)
- **Regel 68-72:** Maakt nieuwe auth user aan via `supabaseAdmin.auth.admin.createUser()`
- **Regel 48-57:** Als user al bestaat, retourneert bestaande `userId` met flag `wasAlreadyCreated: true`

**Code Snippet:**

```typescript
// Regel 6
const { email, password = 'TempPassword123!' } = await request.json();

// Regel 68-72
const { data, error } = await supabaseAdmin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});
```

**Belangrijk:** Deze API route gebruikt **Service Role Key**, dus RLS policies zijn niet van toepassing. De route kan auth users aanmaken ongeacht wie de request doet.

---

### 1.3 Guide Service - Database Creation

**Bestand:** `lib/database.ts`

**Functie:** `guideService.createWithUser()` (regel 2995-3223)

**Functionaliteit:**

1. **Regel 2999-3004:** Checkt of er al een `users` record bestaat voor deze `auth_user_id` en `organisatie_id`
2. **Regel 3007-3037:** Als user bestaat → update role (voeg 'guide' toe aan roles array)
3. **Regel 3038-3078:** Als user niet bestaat → maak nieuw `users` record aan
4. **Regel 3081-3086:** Checkt of er al een `guides` record bestaat voor deze `auth_user_id` en `organisatie_id`
5. **Regel 3089-3144:** Als guide bestaat → update bestaande guide record
6. **Regel 3145-3213:** Als guide niet bestaat → maak nieuw `guides` record aan

**Code Snippet (User Creation):**

```typescript
// Regel 3040-3052
const userData = {
  auth_user_id: authUserId,
  email: formData.email,
  voornaam: formData.voornaam,
  achternaam: formData.achternaam,
  mobiel: formData.mobiel,
  role: ['guide'] as const,
  organisatie_id: organisatieId,
  status: formData.status as 'actief' | 'inactief' | 'pending',
  created_by: createdBy || null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

// Regel 3056-3060
const { data: newUser, error: userError } = await supabase
  .from('users')
  .insert(userData)
  .select()
  .single();
```

**Code Snippet (Guide Creation):**

```typescript
// Regel 3147-3187
const guideData = {
  auth_user_id: authUserId,
  organisatie_id: organisatieId,
  voornaam: formData.voornaam,
  achternaam: formData.achternaam,
  email: formData.email,
  mobiel: formData.mobiel,
  // ... veel meer velden (geboortedatum, nationaliteit, etc.)
  documenten_verificatiestatus: 'pending',
  created_by: createdBy,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

// Regel 3191-3195
const { data: newGuide, error: guideError } = await supabase
  .from('guides')
  .insert(guideData)
  .select()
  .single();
```

---

## 2. Data Structuur & Relaties

### 2.1 Database Tabellen

**Tabel 1: `auth.users` (Supabase Auth)**

- Wordt aangemaakt via `supabaseAdmin.auth.admin.createUser()`
- Bevat: `id`, `email`, `encrypted_password`
- **Geen directe koppeling** met organisaties (globale tabel)

**Tabel 2: `public.users`**

- Wordt aangemaakt in `guideService.createWithUser()` (regel 3056-3060)
- **Verplichte velden:**
  - `auth_user_id` (FK naar `auth.users.id`)
  - `email`
  - `voornaam`
  - `achternaam`
  - `role` (array: `['guide']`)
  - `organisatie_id` (FK naar `organisaties.id`)
  - `status` ('actief' | 'inactief' | 'pending')
- **Optionele velden:** `mobiel`, `created_by`, etc.

**Tabel 3: `public.guides`**

- Wordt aangemaakt in `guideService.createWithUser()` (regel 3191-3195)
- **Verplichte velden:**
  - `id` (UUID, primary key)
  - `organisatie_id` (FK naar `organisaties.id`)
  - `auth_user_id` (FK naar `auth.users.id`)
  - `voornaam`
  - `achternaam`
  - `email`
- **Optionele velden:** `mobiel`, `geboortedatum`, `nationaliteit`, `geslacht`, `adres`, `postcode`, `woonplaats`, `paspoortnummer`, `visum_status`, `medische_aandoeningen`, `rolstoel`, `documenten_verificatiestatus`, etc.

### 2.2 Relaties

**1 Guide → 1 Auth User:**

- `guides.auth_user_id` → `auth.users.id` (one-to-one)

**1 Guide → 1 User Record (per organisatie):**

- `guides.auth_user_id` + `guides.organisatie_id` → `users.auth_user_id` + `users.organisatie_id` (one-to-one per organisatie)

**1 Auth User → Meerdere Guides (multi-org):**

- Een `auth_user` kan meerdere `guides` records hebben (één per organisatie)
- Een `auth_user` kan meerdere `users` records hebben (één per organisatie)

**Voorbeeld:**

```
auth.users: { id: 'abc123', email: 'guide@example.com' }
  ↓
users (org A): { auth_user_id: 'abc123', organisatie_id: 'org-a', role: ['guide'] }
users (org B): { auth_user_id: 'abc123', organisatie_id: 'org-b', role: ['guide'] }
  ↓
guides (org A): { auth_user_id: 'abc123', organisatie_id: 'org-a', ... }
guides (org B): { auth_user_id: 'abc123', organisatie_id: 'org-b', ... }
```

---

## 3. Bestaande Validatie

### 3.1 Duplicate Email Handling

**Niveau 1: Auth Users (`auth.users`)**

- **Locatie:** `app/api/auth/create-user/route.ts` (regel 29-65, 74-113)
- **Validatie:** Checkt of email al bestaat in `auth.users` via `listUsers()` (met paginatie)
- **Gedrag:** Als user al bestaat → retourneert bestaande `userId` met `wasAlreadyCreated: true`
- **Geen error:** De API faalt niet, maar retourneert de bestaande user ID

**Niveau 2: Users Table (`public.users`)**

- **Locatie:** `lib/database.ts` (regel 2999-3037)
- **Validatie:** Checkt of `users` record bestaat voor `auth_user_id` + `organisatie_id`
- **Gedrag:**
  - Als user bestaat → **update** role (voeg 'guide' toe aan roles array)
  - Als user niet bestaat → **create** nieuw record
- **Database Constraint:** `unique_user_email_per_org` index (regel 3066-3071)
  - Error code: `23505` (unique constraint violation)
  - Error message: "Er bestaat al een begeleider met dit e-mailadres..."

**Niveau 3: Guides Table (`public.guides`)**

- **Locatie:** `lib/database.ts` (regel 3081-3213)
- **Validatie:** Checkt of `guides` record bestaat voor `auth_user_id` + `organisatie_id`
- **Gedrag:**
  - Als guide bestaat → **update** bestaande guide record
  - Als guide niet bestaat → **create** nieuw record
- **Database Constraint:** `unique_guide_email_per_org` index (regel 3201-3205)
  - Error code: `23505` (unique constraint violation)
  - Error message: "Er bestaat al een begeleider met dit e-mailadres..."

### 3.2 Validatie Flow Samenvatting

**Scenario 1: Nieuwe Guide (nieuwe email)**

1. `/api/auth/create-user` → maakt nieuwe `auth.user` aan
2. `guideService.createWithUser()` → maakt nieuwe `users` record aan
3. `guideService.createWithUser()` → maakt nieuwe `guides` record aan
4. **Resultaat:** Guide aangemaakt met nieuwe auth account

**Scenario 2: Bestaande Guide (bestaande email, zelfde organisatie)**

1. `/api/auth/create-user` → retourneert bestaande `auth.user.id`
2. `guideService.createWithUser()` → vindt bestaande `users` record → **update** role
3. `guideService.createWithUser()` → vindt bestaande `guides` record → **update** guide data
4. **Resultaat:** Bestaande guide wordt geüpdatet (geen nieuwe guide)

**Scenario 3: Guide voor andere organisatie (bestaande email, andere organisatie)**

1. `/api/auth/create-user` → retourneert bestaande `auth.user.id`
2. `guideService.createWithUser()` → vindt GEEN `users` record voor deze organisatie → **create** nieuw `users` record
3. `guideService.createWithUser()` → vindt GEEN `guides` record voor deze organisatie → **create** nieuw `guides` record
4. **Resultaat:** Nieuwe guide record voor andere organisatie (multi-org support)

**Scenario 4: Duplicate Email Error (zeldzaam)**

- Kan optreden als database constraint wordt geschonden (bijv. race condition)
- Error wordt afgevangen en getoond als: "Er bestaat al een begeleider met dit e-mailadres..."

---

## 4. Security & RLS

### 4.1 RLS Policies voor `guides` Tabel

**Policy 1: "Organisators can create guides in their organisation"**

- **Type:** `INSERT` with `WITH CHECK`
- **Locatie:** Database (migratie bestanden)
- **Logica:**
  ```sql
  CREATE POLICY "Organisators can create guides in their organisation"
  ON public.guides FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE auth_user_id = auth.uid()
      AND role = 'organisator'
      AND status = 'actief'
      AND organisatie_id = guides.organisatie_id
    )
  );
  ```
- **Betekenis:** Een organisator kan alleen guides aanmaken voor zijn/haar eigen organisatie

**Policy 2: "Organisators can insert their guides"**

- **Type:** `INSERT` with `WITH CHECK`
- **Logica:**
  ```sql
  CREATE POLICY "Organisators can insert their guides"
  ON public.guides FOR INSERT
  WITH CHECK (
    organisatie_id IN (
      SELECT users.organisatie_id
      FROM public.users
      WHERE auth_user_id = auth.uid()
    )
  );
  ```
- **Betekenis:** Zelfde als Policy 1, maar met andere check syntax

**Policy 3: "Admins can manage all guides"**

- **Type:** `USING` (voor SELECT, UPDATE, DELETE)
- **Logica:** Admins kunnen alle guides beheren (geen organisatie restrictie)

**Policy 4: "Guides can view/update their own data"**

- **Type:** `SELECT` en `UPDATE`
- **Logica:** `auth_user_id = auth.uid()`
- **Betekenis:** Guides kunnen alleen hun eigen data zien/bewerken

### 4.2 Auth User Creation Security

**API Route:** `app/api/auth/create-user/route.ts`

**Security:**

- **Geen authenticatie vereist:** De route heeft geen `Authorization` header check
- **Service Role Key:** Gebruikt `SUPABASE_SERVICE_ROLE_KEY` (bypass RLS)
- **Risico:** Iedereen kan deze route aanroepen en auth users aanmaken (als de URL bekend is)

**Aanbeveling:**

- Voeg authenticatie toe (bijv. check of caller een organisator is)
- Of verplaats naar een interne API route met `x-admin-secret` header

### 4.3 Database Insert Security

**`guideService.createWithUser()`:**

- Gebruikt **normale Supabase client** (niet admin)
- **RLS policies zijn actief** tijdens inserts
- Organisator moet voldoen aan RLS policy om guide aan te maken
- **Veilig:** Alleen organisatoren kunnen guides aanmaken voor hun eigen organisatie

---

## 5. Samenvatting & Aanbevelingen

### 5.1 Huidige Flow

```
1. Frontend (begeleiders/nieuw/page.tsx)
   ↓ Hardcoded password: 'TempPassword123!'

2. API Route (/api/auth/create-user)
   ↓ supabaseAdmin.auth.admin.createUser()
   ↓ Retourneert userId

3. Guide Service (lib/database.ts)
   ↓ guideService.createWithUser()
   ↓ Maakt/update users record
   ↓ Maakt/update guides record

4. Resultaat: Guide aangemaakt met hardcoded wachtwoord
```

### 5.2 Belangrijke Bevindingen

1. **Hardcoded Password:** `'TempPassword123!'` op 2 plaatsen:
   - `app/dashboard/organisator/begeleiders/nieuw/page.tsx` (regel 136)
   - `app/api/auth/create-user/route.ts` (regel 6, default parameter)

2. **Multi-Org Support:**
   - Een guide kan meerdere records hebben (één per organisatie)
   - `createWithUser()` detecteert automatisch of guide al bestaat voor organisatie

3. **Duplicate Detection:**
   - Auth level: Checkt `auth.users` (retourneert bestaande user)
   - Users level: Checkt `users` table (update of create)
   - Guides level: Checkt `guides` table (update of create)

4. **RLS Security:**
   - ✅ Database inserts zijn beveiligd via RLS policies
   - ⚠️ Auth user creation API heeft geen authenticatie

### 5.3 Aanbevelingen voor Refactoring

1. **Vervang hardcoded password:**
   - Genereer random password (bijv. `crypto.randomUUID()`)
   - Of gebruik geen password (alleen magic link)

2. **E-mail Activatie Flow:**
   - Gebruik `supabaseAdmin.auth.admin.generateLink()` met `type: 'recovery'`
   - Stuur activatie email via `sendBrandedActivationEmail()`
   - Gebruik Rihlaah branding (zoals bij organisatoren)

3. **Onderscheid Nieuwe vs. Bestaande Guide:**
   - Check `wasAlreadyCreated` flag van `/api/auth/create-user`
   - Als `wasAlreadyCreated: true` → stuur "je bent toegevoegd" email
   - Als `wasAlreadyCreated: false` → stuur activatie email

4. **Security Verbetering:**
   - Voeg authenticatie toe aan `/api/auth/create-user` route
   - Of verplaats naar interne API route met `x-admin-secret`

5. **Error Handling:**
   - Huidige duplicate email errors zijn goed afgehandeld
   - Behoud deze validatie in nieuwe flow

---

## 6. Code Snippets

### 6.1 Huidige Create Flow (Frontend)

```typescript
// app/dashboard/organisator/begeleiders/nieuw/page.tsx
const temporaryPassword = 'TempPassword123!';

const response = await fetch('/api/auth/create-user', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: formData.email,
    password: temporaryPassword,
  }),
});

const { userId } = await response.json();
const guideResult = await guideService.createWithUser(
  user.organisatie_id,
  formData,
  userId,
  user.id,
);
```

### 6.2 Huidige Create Flow (Service)

```typescript
// lib/database.ts - guideService.createWithUser()
async createWithUser(organisatieId, formData, authUserId, createdBy) {
  // 1. Check/update users record
  const existingUser = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', authUserId)
    .eq('organisatie_id', organisatieId)
    .maybeSingle()

  if (existingUser) {
    // Update role
  } else {
    // Create user
  }

  // 2. Check/update guides record
  const existingGuide = await supabase
    .from('guides')
    .select('*')
    .eq('auth_user_id', authUserId)
    .eq('organisatie_id', organisatieId)
    .maybeSingle()

  if (existingGuide) {
    // Update guide
  } else {
    // Create guide
  }
}
```

---

**Einde Audit**
