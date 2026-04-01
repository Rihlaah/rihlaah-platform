# Analyse: Pelgrim Activatie Flow

## Overzicht

Deze analyse beschrijft hoe de pelgrim activatie flow momenteel werkt, zodat we deze kunnen hergebruiken voor organisatoren. Het belangrijkste verschil is dat pelgrims organisatie-branding krijgen, terwijl organisatoren Rihlaah-branding moeten krijgen.

---

## 1. Pelgrim Aanmaak Flows

### 1.1 Handmatig Toevoegen (Dashboard)

**Bestand:** `app/dashboard/organisator/pelgrims/nieuw/page.tsx`

**Functie:** `handleSubmit` (regel 123-256)

**Flow:**

1. Regel 136-165: Maakt auth user aan via `/api/auth/create-user` met `password: 'TempPassword123!'`
2. Regel 199: Roept `pilgrimService.createWithUser()` aan met:
   - `pilgrimData` (formulier data)
   - `temporaryPassword: 'TempPassword123!'`
   - `userId` (auth user ID)
   - `user.id` (creator ID)
   - `formData.status` (default: 'actief')

**Belangrijk:**

- ❌ **Geen activatie email wordt direct verstuurd** bij handmatig aanmaken
- Status kan 'actief' of 'inactief' zijn
- Als status 'actief' is, wordt email later verstuurd via cronjob (zie 2.2)

### 1.2 Import (Excel/CSV)

**Bestand:** `app/api/import/pilgrims/route.ts`

**Functie:** `POST` handler (regel 269-1021)

**Flow:**

1. Regel 566-612: Batch creatie van auth users met `password: 'TempPassword123!'`
2. Regel 633-672: Batch creatie van `public.users` records met `status: 'actief'`
3. Regel 675-714: Batch creatie van `pilgrims` records

**Belangrijk:**

- ❌ **Geen activatie email wordt direct verstuurd** bij import
- Alle users krijgen status 'actief'
- Activatie emails worden later verstuurd via cronjob (zie 2.2)

### 1.3 Booking Completion Flow

**Bestand:** `app/api/booking/process-completion/route.ts`

**Functie:** `POST` handler (regel 255-751)

**Flow:**

1. Regel 567-587: Loop door alle pelgrims in de boeking
2. Regel 592-614: Haal pilgrim en user records op
3. Regel 617-623: Update user status via RPC `update_pilgrim_status_for_user`
4. Regel 643-686: **Als status 'actief' is**, verstuur activatie email (zie 2.1)

**Belangrijk:**

- ✅ **Activatie email wordt WEL direct verstuurd** als status 'actief' wordt
- Dit is de enige flow waar email direct wordt verstuurd (niet via cronjob)

---

## 2. Activatie Email Verzending

### 2.1 Direct Verzending (Booking Completion)

**Bestand:** `app/api/booking/process-completion/route.ts`

**Regel:** 642-686

**Flow:**

1. **Voorwaarde:** `updatedUser.status === 'actief'` (regel 643)
2. **Magic Link Generatie:** Regel 653-659
   ```typescript
   const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
     type: 'recovery',
     email: email,
     options: {
       redirectTo: `${siteUrl}/auth/update-password`,
     },
   });
   ```
3. **Branding Ophalen:** Regel 667
   ```typescript
   const { branding } = await getOrganizationBranding(organisationId);
   ```
4. **Email Verzenden:** Regel 673-680
   ```typescript
   await sendBrandedActivationEmail({
     to: email,
     firstName: pilgrim.first_name || 'Beste klant',
     tripName: tripName,
     activationLink: linkData.properties.action_link,
     branding,
     ccOrganisation: true, // (niet meer gebruikt, CC is verwijderd)
   });
   ```

### 2.2 Automatische Verzending (Cronjob)

**Bestand:** `app/api/cron/update-pilgrim-status/route.ts`

**Functie:** `GET` handler (regel 19-317)

**Flow:**

1. Regel 19-100: Haalt alle pelgrims op die status update nodig hebben
2. Regel 101-200: Update status via RPC `update_pilgrim_status_for_user`
3. Regel 201-262: **Als status 'actief' wordt**, verstuur activatie email

**Email Verzending (regel 220-248):**

1. **Magic Link Generatie:** Regel 222-228
   ```typescript
   const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
     type: 'recovery',
     email: userData.email,
     options: {
       redirectTo: `${siteUrl}/auth/update-password`,
     },
   });
   ```
2. **Branding Ophalen:** Regel 234
   ```typescript
   const { branding } = await getOrganizationBranding(org.id);
   ```
3. **Email Verzenden:** Regel 241-248
   ```typescript
   await sendBrandedActivationEmail({
     to: userData.email,
     firstName: userData.voornaam || 'Beste klant',
     tripName: tripName,
     activationLink: linkData.properties.action_link,
     branding,
     ccOrganisation: true, // (niet meer gebruikt, CC is verwijderd)
   });
   ```

**Trigger:** Dagelijks via cronjob (waarschijnlijk via GitHub Actions of Supabase Cron)

---

## 3. Email Template: AccountActivationEmail

### 3.1 Template Bestand

**Bestand:** `emails/AccountActivationEmail.tsx`

### 3.2 Props Interface

```typescript
interface AccountActivationEmailProps {
  firstName: string; // Voornaam van de gebruiker
  tripName: string; // Naam van de reis (voor pelgrims)
  activationLink: string; // Magic link voor wachtwoord instellen
  branding: EmailBranding; // Branding object (kleuren, logo, company info)
}
```

### 3.3 Template Structuur

- **Wrapper:** `EmailLayout` component (regel 33-74)
- **CTA Button:** "Activeer mijn account" (regel 37-40)
- **Inhoud:**
  - Begroeting met `firstName`
  - Uitleg over reisschema (specifiek voor pelgrims)
  - Instructies voor activatie
  - Fallback link (als button niet werkt)
  - Lijst met features na activatie

### 3.4 Aanpassingen voor Organisatoren

**Huidige tekst (regel 48-49):**

```tsx
Je reisschema voor <strong>{tripName}</strong> is nu beschikbaar!
We hebben een persoonlijk account voor je aangemaakt zodat je toegang hebt tot alle informatie over je reis.
```

**Aanbeveling:**

- Maak `tripName` optioneel of gebruik placeholder tekst voor organisatoren
- Pas tekst aan naar: "We hebben een account voor je aangemaakt zodat je toegang hebt tot het Rihlaah platform."

---

## 4. Email Functie: sendBrandedActivationEmail

### 4.1 Functie Locatie

**Bestand:** `lib/email.ts`

**Functie:** `sendBrandedActivationEmail` (regel 183-211)

### 4.2 Parameters Interface

```typescript
interface SendBrandedActivationEmailParams {
  to: string; // Email adres van ontvanger
  firstName: string; // Voornaam
  tripName: string; // Naam van de reis
  activationLink: string; // Magic link
  branding: EmailBranding; // Branding object
  ccOrganisation?: boolean; // (Deprecated, niet meer gebruikt)
}
```

### 4.3 Implementatie Details

- **From:** `${branding.companyName} <bookings@mail.rihlaah.com>` (regel 193)
- **Subject:** `Activeer je account voor ${tripName}` (regel 196)
- **Reply-To:** `branding.companyEmail` (regel 195)
- **Template:** `AccountActivationEmail` component (regel 197-202)

### 4.4 Hergebruik voor Organisatoren

✅ **Deze functie kan direct worden hergebruikt!**

**Aanpassingen nodig:**

1. `tripName` parameter: Voor organisatoren kan dit een placeholder zijn (bijv. "Rihlaah Platform")
2. `branding` parameter: Moet Rihlaah branding zijn (niet organisatie branding)

---

## 5. Branding Systeem

### 5.1 Organisatie Branding (Pelgrims)

**Functie:** `getOrganizationBranding()` in `lib/actions/branding.ts` (regel 95-169)

**Flow:**

1. Regel 102-106: Haalt organisatie data op uit `organisaties` tabel
2. Regel 118-126: Haalt branding settings op uit `organization_booking_settings` tabel
3. Regel 134-147: Bouwt `EmailBranding` object met fallbacks

**Data Bronnen:**

- `organisaties.bedrijfsnaam` → `companyName`
- `organisaties.email` → `companyEmail`
- `organisaties.telefoon` → `companyPhone`
- `organization_booking_settings.branding_logo_url` → `logoUrl`
- `organization_booking_settings.branding_header_background_color` → `headerBackgroundColor`
- `organization_booking_settings.branding_button_color` → `buttonColor`

**Fallback:** Als organisatie niet gevonden wordt, gebruikt `DEFAULT_BRANDING` (regel 112)

### 5.2 Default Branding (Rihlaah)

**Locatie:** `lib/actions/branding.ts` regel 25-32

```typescript
const DEFAULT_BRANDING: EmailBranding = {
  logoUrl: '',
  headerBackgroundColor: '#D4A574', // Warm beige/gold
  buttonColor: '#2563EB', // Blue
  companyName: 'Rihlaah',
  companyEmail: 'info@rihlaah.com',
  companyPhone: '',
};
```

**Belangrijk:**

- ✅ **DEFAULT_BRANDING heeft al Rihlaah waarden!**
- Deze kan direct worden gebruikt voor organisatoren
- Kleuren: Goud (`#D4A574`) en Blauw (`#2563EB`)

### 5.3 Branding Verschil

| Aspect            | Pelgrims                                               | Organisatoren                  |
| :---------------- | :----------------------------------------------------- | :----------------------------- |
| **Branding Bron** | `getOrganizationBranding(organisationId)`              | `DEFAULT_BRANDING` (hardcoded) |
| **Company Name**  | Organisatie bedrijfsnaam                               | "Rihlaah"                      |
| **Logo**          | Organisatie logo (uit `organization_booking_settings`) | Geen logo (lege string)        |
| **Header Color**  | Organisatie kleur (uit settings)                       | `#D4A574` (goud)               |
| **Button Color**  | Organisatie kleur (uit settings)                       | `#2563EB` (blauw)              |
| **Email**         | Organisatie email                                      | `info@rihlaah.com`             |

---

## 6. Magic Link Generatie

### 6.1 Supabase Admin API

**Functie:** `supabaseAdmin.auth.admin.generateLink()`

**Type:** `'recovery'` (password reset link)

**Parameters:**

```typescript
{
  type: 'recovery',
  email: string,
  options: {
    redirectTo: string  // Bijv. 'https://rihlaah.com/auth/update-password'
  }
}
```

**Return:**

```typescript
{
  properties: {
    action_link: string; // De magic link URL
  }
}
```

### 6.2 Gebruik in Pelgrim Flow

**Locaties:**

1. `app/api/booking/process-completion/route.ts` regel 653-659
2. `app/api/cron/update-pilgrim-status/route.ts` regel 222-228

**Redirect URL:**

- `${siteUrl}/auth/update-password`
- `siteUrl` komt van `process.env.NEXT_PUBLIC_SITE_URL`

### 6.3 Hergebruik voor Organisatoren

✅ **Zelfde logica kan worden gebruikt!**

**Aanbeveling:**

- Gebruik dezelfde redirect URL: `/auth/update-password`
- Link is tijdelijk geldig (Supabase default expiry)

---

## 7. Samenvatting: Hergebruik voor Organisatoren

### 7.1 Wat Kan Direct Worden Hergebruikt

#### ✅ Email Template

- **Bestand:** `emails/AccountActivationEmail.tsx`
- **Aanpassing:** Maak `tripName` optioneel of gebruik placeholder tekst

#### ✅ Email Functie

- **Bestand:** `lib/email.ts` → `sendBrandedActivationEmail()`
- **Aanpassing:** Geen, functie is generiek genoeg

#### ✅ Magic Link Generatie

- **Code:** `supabaseAdmin.auth.admin.generateLink({ type: 'recovery', ... })`
- **Aanpassing:** Geen, zelfde logica

### 7.2 Wat Moet Worden Aangepast

#### 🔄 Branding Object

**Huidige Flow (Pelgrims):**

```typescript
const { branding } = await getOrganizationBranding(organisationId);
```

**Nieuwe Flow (Organisatoren):**

```typescript
// Optie 1: Direct DEFAULT_BRANDING gebruiken
import { DEFAULT_BRANDING } from '@/lib/actions/branding'; // (moet geëxporteerd worden)

// Optie 2: Nieuwe functie maken
const branding = getRihlaahBranding(); // Retourneert DEFAULT_BRANDING
```

**Aanbeveling:** Export `DEFAULT_BRANDING` uit `lib/actions/branding.ts` en gebruik direct.

#### 🔄 Trip Name Parameter

**Huidige Flow (Pelgrims):**

```typescript
tripName: tripName; // Van booking/trip data
```

**Nieuwe Flow (Organisatoren):**

```typescript
tripName: 'Rihlaah Platform'; // Of maak parameter optioneel
```

**Aanbeveling:** Maak `tripName` optioneel in `AccountActivationEmail` en gebruik fallback tekst.

### 7.3 Implementatie Stappen

#### Stap 1: Export DEFAULT_BRANDING

**Bestand:** `lib/actions/branding.ts`

- Export `DEFAULT_BRANDING` constant (regel 25-32)

#### Stap 2: Pas AccountActivationEmail aan

**Bestand:** `emails/AccountActivationEmail.tsx`

- Maak `tripName` optioneel: `tripName?: string`
- Gebruik fallback tekst als `tripName` ontbreekt:
  ```tsx
  Je account voor <strong>Rihlaah</strong> is nu beschikbaar!
  ```

#### Stap 3: Nieuwe Helper Functie (Optioneel)

**Bestand:** `lib/actions/branding.ts`

```typescript
export function getRihlaahBranding(): EmailBranding {
  return DEFAULT_BRANDING;
}
```

#### Stap 4: Update Organisator Aanmaak Flow

**Bestanden:**

- `app/dashboard/admin/organisaties/[id]/page.tsx` → `handleAddOrganisator`
- `app/dashboard/organisator/mijn-organisatie/page.tsx` → `handleAddOrganisator`

**Wijzigingen:**

1. Verwijder wachtwoord parameter uit `createAuthUser()` call
2. Maak auth user aan **zonder wachtwoord** (of met `null`)
3. Genereer magic link direct na user creatie
4. Verstuur activatie email met Rihlaah branding

---

## 8. Code Referenties

### 8.1 Pelgrim Activatie Email Flows

- **Booking Completion:** `app/api/booking/process-completion/route.ts` regel 642-686
- **Cronjob:** `app/api/cron/update-pilgrim-status/route.ts` regel 201-262

### 8.2 Email Functie

- **Functie:** `lib/email.ts` regel 183-211
- **Template:** `emails/AccountActivationEmail.tsx` regel 13-138

### 8.3 Branding

- **Organisatie Branding:** `lib/actions/branding.ts` regel 95-169
- **Default Branding:** `lib/actions/branding.ts` regel 25-32

### 8.4 Magic Link

- **Generatie:** `supabaseAdmin.auth.admin.generateLink()` met `type: 'recovery'`
- **Redirect:** `/auth/update-password`

---

## 9. Aanbevelingen

### 9.1 Branding Aanpak

**Optie A: Direct DEFAULT_BRANDING gebruiken**

- ✅ Eenvoudig
- ✅ Geen extra functie nodig
- ⚠️ Moet `DEFAULT_BRANDING` exporteren

**Optie B: Nieuwe functie `getRihlaahBranding()`**

- ✅ Duidelijke intentie
- ✅ Mogelijkheid voor toekomstige aanpassingen
- ⚠️ Extra functie

**Aanbeveling:** Optie A (export `DEFAULT_BRANDING`)

### 9.2 Trip Name Aanpak

**Optie A: Maak parameter optioneel**

```typescript
tripName?: string
// In template: tripName || 'Rihlaah Platform'
```

**Optie B: Gebruik placeholder voor organisatoren**

```typescript
tripName: 'Rihlaah Platform'; // Altijd deze waarde voor organisatoren
```

**Aanbeveling:** Optie A (flexibeler, kan ook voor andere use cases gebruikt worden)

### 9.3 Email Template Aanpassing

**Huidige tekst (pelgrim-specifiek):**

```tsx
Je reisschema voor <strong>{tripName}</strong> is nu beschikbaar!
```

**Nieuwe tekst (generiek):**

```tsx
{tripName ? (
  <>Je reisschema voor <strong>{tripName}</strong> is nu beschikbaar!</>
) : (
  <>Je account voor <strong>Rihlaah</strong> is nu beschikbaar!</>
)}
We hebben een persoonlijk account voor je aangemaakt zodat je toegang hebt tot het platform.
```

**Aanbeveling:** Maak tekst generieker, maar behoud trip-specifieke tekst voor pelgrims.

---

**Einde Analyse**
