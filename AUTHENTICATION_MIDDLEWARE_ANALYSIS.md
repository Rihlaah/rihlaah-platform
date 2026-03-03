# Authenticatie Middleware Analyse

**Datum:** 4 januari 2026  
**Probleem:** Publieke pagina's (zoals `/book/...` en `/pay/...`) redirecten onterecht naar de login pagina.

---

## 1. De Matcher Configuratie

**Locatie:** `middleware.ts` regel 106-109

```typescript
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
```

### Analyse:

- ✅ **Matcht ALLE routes** behalve:
  - `_next/static`
  - `_next/image`
  - `favicon.ico`
  - Afbeeldingen (svg, png, jpg, jpeg, gif, webp)
- ❌ **Probleem:** `/book/...` en `/pay/...` worden **WEL** gematcht door de middleware
- Dit betekent dat deze routes door de middleware worden verwerkt

---

## 2. De Redirect Logica

**Locatie:** `middleware.ts` regel 46-75

### Stap 1: Public Paths Check (regel 46-50)

```typescript
const publicPaths = [
  '/login',
  '/register',
  '/api/public',
  '/api/auth',
  '/auth',
  '/booking',
  '/_next',
  '/favicon.ico',
];
if (publicPaths.some((path) => pathname.startsWith(path))) {
  return response;
}
```

**Probleem geïdentificeerd:**

- ❌ `/book` staat **NIET** in de `publicPaths` array
- ❌ `/pay` staat **NIET** in de `publicPaths` array
- ✅ `/booking` staat er wel in, maar dat is een andere route

**Gevolg:**

- Routes die beginnen met `/book/...` worden **NIET** overgeslagen
- Routes die beginnen met `/pay/...` worden **NIET** overgeslagen
- De middleware gaat door naar de authenticatie check

### Stap 2: Sessie Check (regel 52-75)

```typescript
// 1. Check Sessie
const {
  data: { user },
  error: authError,
} = await supabase.auth.getUser();

// Als er geen user is -> redirect naar login
if (!user) {
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  return NextResponse.redirect(url);
}
```

**Gevolg:**

- Voor routes die niet in `publicPaths` staan (zoals `/book/...` en `/pay/...`):
  1. De middleware checkt of er een user sessie is
  2. Als er **geen user** is → **redirect naar `/login`**
  3. Dit gebeurt **VOOR** de pagina wordt geladen

---

## 3. Layout Check

**Locatie:** `app/layout.tsx`

### Analyse:

- ✅ `app/layout.tsx` doet **GEEN** server-side sessie validatie
- ✅ Het is puur een wrapper component zonder authenticatie logica
- ❌ `app/(public)/layout.tsx` bestaat **NIET**

**Conclusie:**

- De layout veroorzaakt **NIET** de redirect
- Het probleem zit volledig in de middleware

---

## Root Cause Analyse

### Waarom gebeurt de redirect?

1. **Matcher vangt routes op:**
   - De matcher matcht `/book/...` en `/pay/...` routes
   - Deze routes worden door de middleware verwerkt

2. **Public paths check faalt:**
   - `/book` en `/pay` staan **NIET** in de `publicPaths` array
   - Alleen `/booking` staat erin (wat een andere route is)
   - De middleware denkt dat deze routes **beveiligd** zijn

3. **Authenticatie check faalt:**
   - Voor niet-publieke routes checkt de middleware op een user sessie
   - Voor publieke bezoekers (zonder login) is er geen user
   - → **Redirect naar `/login`**

### Visuele Flow

```
Request: /book/org-slug/trip-slug
    ↓
Middleware matcher: ✅ MATCHT
    ↓
Public paths check: ❌ /book staat NIET in publicPaths
    ↓
Sessie check: ❌ Geen user gevonden
    ↓
Redirect: → /login ❌
```

**Verwacht gedrag:**

```
Request: /book/org-slug/trip-slug
    ↓
Middleware matcher: ✅ MATCHT
    ↓
Public paths check: ✅ /book staat in publicPaths
    ↓
Return response: ✅ Laat pagina laden
```

---

## Samenvatting

| Component        | Status                      | Impact                               |
| ---------------- | --------------------------- | ------------------------------------ |
| **Matcher**      | Matcht `/book` en `/pay`    | Routes worden verwerkt               |
| **Public Paths** | `/book` en `/pay` ontbreken | Routes worden als beveiligd gezien   |
| **Sessie Check** | Redirect bij geen user      | Publieke bezoekers worden geredirect |
| **Layout**       | Geen validatie              | Geen impact                          |

**Conclusie:**
De redirect gebeurt omdat `/book` en `/pay` routes **niet** worden herkend als publieke routes in de `publicPaths` array. De middleware behandelt ze als beveiligde routes en vereist authenticatie, waardoor publieke bezoekers (zonder sessie) worden geredirect naar `/login`.

---

## Aanbevolen Oplossing

Voeg de volgende paths toe aan de `publicPaths` array in `middleware.ts`:

```typescript
const publicPaths = [
  '/login',
  '/register',
  '/api/public',
  '/api/auth',
  '/auth',
  '/booking', // Bestaand
  '/book', // ✅ TOEVOEGEN
  '/pay', // ✅ TOEVOEGEN
  '/_next',
  '/favicon.ico',
];
```

Dit zorgt ervoor dat:

- Routes die beginnen met `/book/...` worden overgeslagen
- Routes die beginnen met `/pay/...` worden overgeslagen
- Publieke bezoekers kunnen deze pagina's bezoeken zonder login
