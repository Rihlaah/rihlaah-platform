# Analyse: Organisator Aanmaak Flow

## Overzicht

Deze analyse beschrijft de huidige implementatie voor het aanmaken van nieuwe organisatoren (gebruikers met rol 'organisator'). Het doel is om te identificeren waar het wachtwoord wordt gegenereerd en of er momenteel een email wordt verstuurd, zodat we kunnen overstappen naar een activatie-flow.

---

## 1. Locaties waar Organisatoren worden Aangemaakt

### 1.1 Admin Dashboard

**Bestand:** `app/dashboard/admin/organisaties/[id]/page.tsx`

**Functie:** `handleAddOrganisator` (regel 342-399)

**Flow:**

1. Regel 365: Roept `createAuthUser(newOrganisator.email)` aan
2. Regel 370: Roept `organisatorService.createWithUser()` aan met:
   - `organisatie.id`
   - `newOrganisator` (form data)
   - `authUserId` (van stap 1)
   - `creatorId` (admin user ID voor tracking)
   - `skipLimitCheck: true` (admin kan limiet overslaan)

**Formulier velden:**

- `voornaam` (regel 1088)
- `achternaam` (regel 1095)
- `email` (regel 1102)
- `mobiel` (regel 1109)
- `status` (regel 1114-1121: "actief", "inactief", of "pending")

### 1.2 Organisator Dashboard (Mijn Organisatie)

**Bestand:** `app/dashboard/organisator/mijn-organisatie/page.tsx`

**Functie:** `handleAddOrganisator` (regel 452-520)

**Flow:**

1. Regel 464-482: Controleert eerst of er nog organisatoren toegevoegd kunnen worden via `/api/organisatoren/can-add`
2. Regel 485: Roept `createAuthUser(newOrganisatorData.email)` aan
3. Regel 488: Roept `organisatorService.createWithUser()` aan met:
   - `user.organisatie_id`
   - Form data object
   - `authUserId` (van stap 2)
   - `user.id` (creator ID)
   - `skipLimitCheck: true` (limiet al gecontroleerd via API)

**Formulier velden:**

- `voornaam` (regel 34)
- `achternaam` (regel 35)
- `email` (regel 37)
- `mobiel` (regel 38)
- `status` (regel 39: default 'actief')

### 1.3 Nieuwe Organisatie met Organisatoren

**Bestand:** `app/dashboard/admin/organisaties/nieuw/page.tsx`

**Functie:** `handleSave` (regel 141-196)

**Flow:**

1. Regel 168: Roept `organisatieWithOrganisatorsService.createOrganisatieWithOrganisatorsAndUsers()` aan
2. Deze functie maakt meerdere organisatoren aan in een loop (zie `lib/database.ts` regel 1168-1216)

---

## 2. Auth User Aanmaak

### 2.1 Helper Functie

**Bestand:** `lib/authAdmin.ts`

**Functie:** `createAuthUser` (regel 5-34)

**Parameters:**

- `email: string` (verplicht)
- `password: string = 'TempPassword123!'` (optioneel, default waarde)

**Implementatie:**

- Regel 9-15: Roept `/api/auth/create-user` API route aan
- Stuurt `email` en `password` in de request body
- Retourneert `userId` (auth user ID)

### 2.2 API Route

**Bestand:** `app/api/auth/create-user/route.ts`

**Functie:** `POST` handler (regel 4-143)

**Wachtwoord Logica:**

- Regel 6: Default password is `'TempPassword123!'` als parameter niet wordt meegegeven
- Regel 68-72: Gebruikt `supabaseAdmin.auth.admin.createUser()` met:
  ```typescript
  {
    email,
    password,  // Standaard: 'TempPassword123!'
    email_confirm: true  // Email wordt direct bevestigd
  }
  ```

**Belangrijke Details:**

- Regel 29-65: Controleert eerst of user al bestaat in `auth.users` (met paginatie)
- Regel 68-72: Maakt nieuwe auth user aan als deze niet bestaat
- Regel 74-118: Error handling voor "user already exists" scenario's
- **Geen email wordt verstuurd** - alleen auth user wordt aangemaakt

---

## 3. Database User Aanmaak

### 3.1 Service Functie

**Bestand:** `lib/database.ts`

**Functie:** `organisatorService.createWithUser` (regel 783-897)

**Flow:**

1. Regel 784-837: Controleert organisator limiet (tenzij `skipLimitCheck = true`)
2. Regel 840-853: Maakt `userData` object aan met:
   - `auth_user_id`: De auth user ID van stap 1
   - `email`: Van form data
   - `voornaam`, `achternaam`, `mobiel`: Van form data
   - `role: ['organisator']`
   - `organisatie_id`: Van parameter
   - `status`: Van form data ('actief', 'inactief', of 'pending')
   - `created_by`: Creator ID (optioneel)
3. Regel 858-862: Insert in `users` tabel
4. Regel 864-876: Error handling (duplicate email check)

**Belangrijke Details:**

- **Geen email wordt verstuurd** in deze functie
- Alleen database record wordt aangemaakt
- Status kan 'actief', 'inactief', of 'pending' zijn

---

## 4. Wachtwoord Bron

### 4.1 Standaard Wachtwoord

**Waarde:** `'TempPassword123!'`

**Locaties waar dit wordt gebruikt:**

1. **`lib/authAdmin.ts` regel 5:**

   ```typescript
   export async function createAuthUser(
     email: string,
     password: string = 'TempPassword123!',
   ): Promise<string>;
   ```

2. **`app/api/auth/create-user/route.ts` regel 6:**

   ```typescript
   const { email, password = 'TempPassword123!' } = await request.json();
   ```

3. **`lib/database.ts` regel 1180:**

   ```typescript
   password: 'TempPassword123!'; // In createOrganisatieWithOrganisatorsAndUsers
   ```

4. **`app/dashboard/organisator/begeleiders/nieuw/page.tsx` regel 136:**
   ```typescript
   const temporaryPassword = 'TempPassword123!';
   ```

### 4.2 Wachtwoord Type

- **Hardcoded string** - geen random generator
- **Zelfde wachtwoord voor alle nieuwe organisatoren**
- **Niet veilig** - alle nieuwe organisatoren hebben hetzelfde standaard wachtwoord

---

## 5. Email Verzending

### 5.1 Huidige Status

**❌ GEEN EMAIL WORDT VERSTUURD** bij het aanmaken van een organisator.

**Bevindingen:**

- Geen email logica in `handleAddOrganisator` functies
- Geen email logica in `createAuthUser` functie
- Geen email logica in `organisatorService.createWithUser` functie
- Geen email logica in `/api/auth/create-user` route

### 5.2 Beschikbare Email Templates

Er bestaat wel een `AccountActivationEmail` template (`emails/AccountActivationEmail.tsx`), maar deze wordt **alleen gebruikt voor pelgrims**:

- **Pelgrim activatie:** `app/api/booking/process-completion/route.ts` regel 673-680
- **Cronjob activatie:** `app/api/cron/update-pilgrim-status/route.ts` regel 241-248

**Email functie:** `sendBrandedActivationEmail` in `lib/email.ts` (regel 183-211)

- Vereist: `firstName`, `tripName`, `activationLink`, `branding`
- Gebruikt magic link voor password reset (type: 'recovery')

---

## 6. Samenvatting

### 6.1 Huidige Flow

1. **Formulier submit** → `handleAddOrganisator` (admin of organisator pagina)
2. **Auth user aanmaken** → `createAuthUser(email)` → `/api/auth/create-user`
3. **Auth user creation** → `supabaseAdmin.auth.admin.createUser()` met:
   - Email: Van formulier
   - Password: `'TempPassword123!'` (hardcoded)
   - `email_confirm: true` (direct bevestigd)
4. **Database user aanmaken** → `organisatorService.createWithUser()`
5. **Insert in `users` tabel** met rol 'organisator'
6. **❌ Geen email wordt verstuurd**

### 6.2 Problemen

1. **Veiligheid:** Alle nieuwe organisatoren krijgen hetzelfde standaard wachtwoord
2. **Gebruikerservaring:** Nieuwe organisator weet niet wat het wachtwoord is
3. **Geen activatie flow:** Account is direct actief zonder verificatie
4. **Geen email notificatie:** Nieuwe organisator krijgt geen welkomstmail

### 6.3 Aanbevelingen voor Activatie Flow

1. **Wachtwoord verwijderen:** Gebruik geen standaard wachtwoord, maak account aan zonder wachtwoord
2. **Magic link genereren:** Gebruik `supabaseAdmin.auth.admin.generateLink()` met type 'recovery' of 'invite'
3. **Activatie email versturen:** Gebruik bestaande `AccountActivationEmail` template (mogelijk aanpassen voor organisatoren)
4. **Status management:** Zet nieuwe organisator op status 'pending' tot activatie
5. **Email functie:** Maak nieuwe functie `sendBrandedOrganizerActivationEmail` of pas bestaande aan

---

## 7. Code Referenties

### 7.1 Admin Dashboard

- **Bestand:** `app/dashboard/admin/organisaties/[id]/page.tsx`
- **Functie:** `handleAddOrganisator` (regel 342-399)
- **Formulier:** Regel 1081-1138

### 7.2 Organisator Dashboard

- **Bestand:** `app/dashboard/organisator/mijn-organisatie/page.tsx`
- **Functie:** `handleAddOrganisator` (regel 452-520)
- **Formulier:** Regel 1100-1153 (ongeveer)

### 7.3 Auth User Creation

- **Helper:** `lib/authAdmin.ts` regel 5-34
- **API Route:** `app/api/auth/create-user/route.ts` regel 4-143
- **Supabase call:** Regel 68-72

### 7.4 Database User Creation

- **Service:** `lib/database.ts` regel 783-897
- **Insert:** Regel 858-862

### 7.5 Wachtwoord Constanten

- `lib/authAdmin.ts` regel 5: `'TempPassword123!'`
- `app/api/auth/create-user/route.ts` regel 6: `'TempPassword123!'`
- `lib/database.ts` regel 1180: `'TempPassword123!'`
- `app/dashboard/organisator/begeleiders/nieuw/page.tsx` regel 136: `'TempPassword123!'`

---

## 8. Email Template Referenties

### 8.1 AccountActivationEmail

- **Template:** `emails/AccountActivationEmail.tsx`
- **Functie:** `sendBrandedActivationEmail` in `lib/email.ts` regel 183-211
- **Gebruik:** Alleen voor pelgrims (niet voor organisatoren)

### 8.2 Email Layout

- **Template:** `emails/EmailLayout.tsx`
- **Branding:** `lib/actions/branding.ts` → `getOrganizationBranding()`

---

**Einde Analyse**
