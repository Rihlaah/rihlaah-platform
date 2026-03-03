# Auth Flow Audit: Password Reset & Activation Links

## Executive Summary

**Probleem:** De password reset flow gebruikt inconsistente redirect URLs, wat resulteert in een mix van client-side (hash fragments) en server-side (PKCE/cookies) flows. De `update-password` pagina verwacht tokens in de URL, maar de callback route zet cookies.

**Status:**

- ✅ `app/api/auth/forgot-password/route.ts` - **GEFIXT** (gebruikt callback route)
- ❌ `app/api/auth/send-organizer-activation/route.ts` - **NOG FOUT** (direct naar update-password)
- ❌ `lib/actions/pilgrims.ts` - **NOG FOUT** (direct naar update-password)
- ❌ `app/api/cron/update-pilgrim-status/route.ts` - **NOG FOUT** (direct naar update-password)
- ❌ `app/api/booking/process-completion/route.ts` - **NOG FOUT** (direct naar update-password)

---

## Taak 1: Link Generators Analyse

### 1.1 `app/api/auth/forgot-password/route.ts` ✅ GEFIXT

**Locatie:** Regel 81

**Code:**

```typescript
// FIX: Stuur gebruiker eerst naar de callback route om in te loggen (PKCE flow),
// daarna pas doorsturen naar de update-password pagina.
const redirectTo = `${siteUrl}/auth/callback?next=/auth/update-password`;
```

**Status:** ✅ **CORRECT** - Gebruikt callback route met `next` parameter.

---

### 1.2 `app/api/auth/send-organizer-activation/route.ts` ❌ FOUT

**Locatie:** Regel 34

**Code:**

```typescript
const redirectUrl = `${siteUrl}/auth/update-password`;

const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
  type: 'recovery',
  email: email,
  options: {
    redirectTo: redirectUrl, // ❌ FOUT: Direct naar update-password
  },
});
```

**Probleem:** Direct redirect naar `/auth/update-password` zonder via callback route te gaan. Dit resulteert in een client-side flow met hash fragments (`#access_token=...`) in plaats van server-side PKCE flow.

**Fix Vereist:**

```typescript
const redirectUrl = `${siteUrl}/auth/callback?next=/auth/update-password`;
```

---

### 1.3 `lib/actions/pilgrims.ts` ❌ FOUT

**Locatie:** Regel 74

**Code:**

```typescript
const redirectTo = `${siteUrl}/auth/update-password`;

const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
  type: 'recovery',
  email: pilgrim.email,
  options: {
    redirectTo: redirectTo, // ❌ FOUT: Direct naar update-password
  },
});
```

**Probleem:** Zelfde probleem als hierboven - direct redirect zonder callback route.

**Fix Vereist:**

```typescript
const redirectTo = `${siteUrl}/auth/callback?next=/auth/update-password`;
```

---

### 1.4 `app/api/cron/update-pilgrim-status/route.ts` ❌ FOUT

**Locatie:** Regel 220

**Code:**

```typescript
const redirectUrl = `${siteUrl}/auth/update-password`;

const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
  type: 'recovery',
  email: userData.email,
  options: {
    redirectTo: redirectUrl, // ❌ FOUT: Direct naar update-password
  },
});
```

**Probleem:** Zelfde probleem - direct redirect zonder callback route.

**Fix Vereist:**

```typescript
const redirectUrl = `${siteUrl}/auth/callback?next=/auth/update-password`;
```

---

### 1.5 `app/api/booking/process-completion/route.ts` ❌ FOUT

**Locatie:** Regel 651

**Code:**

```typescript
const redirectUrl = `${siteUrl}/auth/update-password`;

const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
  type: 'recovery',
  email: email,
  options: {
    redirectTo: redirectUrl, // ❌ FOUT: Direct naar update-password
  },
});
```

**Probleem:** Zelfde probleem - direct redirect zonder callback route.

**Fix Vereist:**

```typescript
const redirectUrl = `${siteUrl}/auth/callback?next=/auth/update-password`;
```

---

## Taak 2: Auth Callback Handler Analyse

### 2.1 `app/auth/callback/route.ts` ✅ CORRECT

**Locatie:** Volledig bestand

**Code:**

```typescript
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/dashboard';

  if (code) {
    // Create response first which we will attach cookies to
    const response = NextResponse.redirect(`${origin}${next}`);

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              request.cookies.set(name, value); // Update request for immediate usage
              response.cookies.set(name, value, options); // Update response for browser
            });
          },
        },
      },
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return response;
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_code_error`);
}
```

**Status:** ✅ **CORRECT GEÏMPLEMENTEERD**

**Bevindingen:**

1. ✅ Gebruikt `exchangeCodeForSession(code)` - correct PKCE flow
2. ✅ Zet cookies op `response` object - correct voor browser
3. ✅ Ondersteunt `next` parameter voor custom redirects
4. ✅ Error handling aanwezig

**Conclusie:** De callback route is correct geïmplementeerd volgens Supabase SSR best practices.

---

## Taak 3: Client Pagina Analyse

### 3.1 `app/auth/update-password/page.tsx` ⚠️ GEMIXTE IMPLEMENTATIE

**Locatie:** Regel 102-132 (useEffect voor sessie check)

**Code:**

```typescript
useEffect(() => {
  const checkSession = async () => {
    // Check if we have access token in URL (from magic link)
    const accessToken = searchParams.get('access_token');
    const refreshToken = searchParams.get('refresh_token');

    if (accessToken && refreshToken) {
      // Set session from URL params
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (!error && data.session) {
        setIsValidSession(true);
      } else {
        setError('Ongeldige of verlopen activatie link.');
      }
    } else {
      // Check if user already has an active session
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        setIsValidSession(true);
      } else {
        setError('Geen geldige sessie gevonden. Gebruik de activatie link uit uw e-mail.');
      }
    }
  };

  checkSession();
}, [searchParams]);
```

**Status:** ⚠️ **GEMIXTE IMPLEMENTATIE** - Ondersteunt beide flows, maar prioriteert verkeerde flow.

**Bevindingen:**

1. ✅ **Goed:** Controleert eerst op URL params (`access_token`, `refresh_token`) - voor client-side flow
2. ✅ **Goed:** Fallback naar `getSession()` - voor server-side flow met cookies
3. ⚠️ **Probleem:** Prioriteert URL params boven cookies, wat betekent dat als beide aanwezig zijn, de URL params worden gebruikt (verkeerde flow)

**Conclusie:** De pagina ondersteunt beide flows, maar de volgorde is suboptimaal. Als de callback route correct werkt, zouden er GEEN URL params moeten zijn - alleen cookies. De huidige implementatie werkt, maar is niet optimaal.

---

## Taak 4: Discrepantie Analyse

### 4.1 Het Probleem

**Wanneer `redirectTo` direct naar `/auth/update-password` wijst:**

1. Supabase genereert een link met `redirect_to=/auth/update-password`
2. Gebruiker klikt op link → Supabase redirect naar `/auth/update-password#access_token=...&refresh_token=...`
3. Browser laadt pagina met hash fragments in URL
4. Client-side JavaScript (`update-password/page.tsx`) leest tokens uit URL hash
5. `supabase.auth.setSession()` wordt aangeroepen met tokens uit URL
6. Sessie wordt opgeslagen in localStorage (niet in cookies!)
7. Middleware kan de sessie NIET lezen (omdat het in localStorage staat, niet in cookies)

**Wanneer `redirectTo` naar `/auth/callback?next=/auth/update-password` wijst:**

1. Supabase genereert een link met `redirect_to=/auth/callback?next=/auth/update-password`
2. Gebruiker klikt op link → Supabase redirect naar `/auth/callback?code=...&next=/auth/update-password`
3. Server-side route handler (`callback/route.ts`) wisselt `code` in voor sessie via `exchangeCodeForSession()`
4. Cookies worden gezet op `response` object
5. Browser ontvangt cookies en redirect naar `/auth/update-password`
6. Client-side JavaScript (`update-password/page.tsx`) leest sessie uit cookies via `getSession()`
7. Sessie is beschikbaar voor middleware (omdat het in cookies staat)

### 4.2 Waarom Stap 1 Niet Aansluit Op Stap 2 en 3

**Discrepantie 1: Link Generators**

- ❌ 4 van de 5 link generators gebruiken direct `/auth/update-password`
- ✅ 1 van de 5 link generators gebruikt `/auth/callback?next=/auth/update-password`
- **Impact:** Inconsistente flows - sommige links werken, andere niet

**Discrepantie 2: Client Pagina Prioriteit**

- De `update-password` pagina prioriteert URL params boven cookies
- Dit werkt, maar is niet optimaal omdat de callback route GEEN URL params zou moeten achterlaten
- **Impact:** Pagina werkt, maar is niet optimaal geoptimaliseerd voor server-side flow

**Discrepantie 3: Middleware Compatibiliteit**

- Middleware leest sessie uit cookies (via `createServerClient` met cookies)
- Client-side flow slaat sessie op in localStorage
- **Impact:** Middleware kan sessie niet lezen bij client-side flow → gebruiker wordt doorgestuurd naar login

---

## Aanbevelingen

### Prioriteit 1: Fix Alle Link Generators

Update alle link generators om de callback route te gebruiken:

1. ✅ `app/api/auth/forgot-password/route.ts` - **AL GEFIXT**
2. ❌ `app/api/auth/send-organizer-activation/route.ts` - **FIX NODIG**
3. ❌ `lib/actions/pilgrims.ts` - **FIX NODIG**
4. ❌ `app/api/cron/update-pilgrim-status/route.ts` - **FIX NODIG**
5. ❌ `app/api/booking/process-completion/route.ts` - **FIX NODIG**

**Fix Pattern:**

```typescript
// OUD:
const redirectUrl = `${siteUrl}/auth/update-password`;

// NIEUW:
const redirectUrl = `${siteUrl}/auth/callback?next=/auth/update-password`;
```

### Prioriteit 2: Optimaliseer Client Pagina (Optioneel)

De `update-password` pagina kan worden geoptimaliseerd om eerst cookies te checken, daarna pas URL params:

```typescript
// Check if user already has an active session (from cookies)
const {
  data: { session },
} = await supabase.auth.getSession();
if (session) {
  setIsValidSession(true);
  return;
}

// Fallback: Check if we have access token in URL (legacy client-side flow)
const accessToken = searchParams.get('access_token');
const refreshToken = searchParams.get('refresh_token');
if (accessToken && refreshToken) {
  // ... setSession logic
}
```

**Let op:** Dit is optioneel omdat de huidige implementatie werkt, maar de volgorde is suboptimaal.

---

## Conclusie

**Root Cause:** Inconsistente `redirectTo` URLs in link generators. De meeste gebruiken direct `/auth/update-password`, wat resulteert in een client-side flow met hash fragments. Alleen `forgot-password` route gebruikt de correcte callback route.

**Impact:**

- Organisator activatie links werken niet correct
- Pelgrim activatie links werken niet correct
- Password reset links werken WEL (na fix)
- Middleware kan sessies niet lezen bij client-side flow

**Oplossing:** Update alle link generators om `/auth/callback?next=/auth/update-password` te gebruiken in plaats van direct `/auth/update-password`.
