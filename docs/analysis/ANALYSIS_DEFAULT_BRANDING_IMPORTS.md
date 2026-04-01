# Analyse: DEFAULT_BRANDING Imports

## Overzicht

Deze analyse documenteert alle bestanden die `DEFAULT_BRANDING` gebruiken en of ze correct geïmporteerd worden uit `lib/constants/branding.ts`.

---

## ✅ Correct Geïmporteerd

### 1. `app/api/auth/send-organizer-activation/route.ts`

**Status:** ✅ **CORRECT**

- **Regel 4:** `import { DEFAULT_BRANDING } from '@/lib/constants/branding'`
- **Gebruik:** Regel 58 - gebruikt `DEFAULT_BRANDING` voor organisator activatie emails
- **Actie:** Geen wijziging nodig

### 2. `lib/actions/branding.ts`

**Status:** ✅ **CORRECT**

- **Regel 5:** `import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding'`
- **Gebruik:** Regel 56, 82, 86, 88, 109 - gebruikt `DEFAULT_BRANDING` als fallback
- **Actie:** Geen wijziging nodig

---

## ⚠️ Lokale Definities (Kunnen Worden Vervangen)

### 1. `app/api/internal/send-booking-confirmation/route.ts`

**Status:** ⚠️ **LOKALE DEFINITIE**

- **Regel 23-30:** Lokale `DEFAULT_BRANDING` definitie
- **Regel 36-69:** Lokale `normalizeColor` functie
- **Gebruik:** Regel 95, 116, 119, 123, 125-127, 143, 343-348

**Aanbeveling:**

- Vervang lokale definitie door import: `import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding'`
- Verwijder lokale definities (regel 23-69)
- Dit voorkomt code duplicatie en zorgt voor consistentie

**Actie:** **CORRIGEREN** - Vervang lokale definitie door import

---

## ✅ Edge Functions (Lokale Definities OK)

### 1. `supabase/functions/webhook-stripe/index.ts`

**Status:** ✅ **LOKAAL (CORRECT)**

- **Regel 31-38:** Lokale `DEFAULT_BRANDING` definitie
- **Regel 44-77:** Lokale `normalizeColor` functie
- **Reden:** Edge Functions kunnen geen Next.js modules importeren (Deno runtime)
- **Actie:** Geen wijziging nodig - lokale definitie is correct voor Edge Functions

---

## 📄 Documentatie (Geen Actie Nodig)

### 1. `ANALYSIS_PILGRIM_ACTIVATION.md`

**Status:** 📄 **DOCUMENTATIE**

- **Regel 333:** `import { DEFAULT_BRANDING } from '@/lib/actions/branding' // (moet geëxporteerd worden)`
- **Actie:** Geen wijziging nodig - dit is oude documentatie die kan worden geüpdatet, maar is niet functioneel

---

## 🔍 Andere Bestanden (Geen DEFAULT_BRANDING Import)

De volgende bestanden gebruiken `DEFAULT_BRANDING` maar importeren het uit andere bronnen:

### 1. Public Pages (Gebruiken `utils/public-page-defaults.ts`)

- `app/(public)/booking/success/page.tsx` - Import uit `@/utils/public-page-defaults`
- `app/(public)/pay/[id]/page.tsx` - Import uit `@/utils/public-page-defaults`
- `app/(public)/book/[orgSlug]/[tripSlug]/page.tsx` - Import uit `@/utils/public-page-defaults`
- `app/(public)/booking/cancel/page.tsx` - Import uit `@/utils/public-page-defaults`

**Status:** ✅ **CORRECT** - Deze gebruiken een andere `DEFAULT_BRANDING` constante voor public pages (andere waarden)

---

## 📊 Samenvatting

| Bestand                                               | Status              | Actie Vereist     |
| :---------------------------------------------------- | :------------------ | :---------------- |
| `app/api/auth/send-organizer-activation/route.ts`     | ✅ Correct          | Geen              |
| `lib/actions/branding.ts`                             | ✅ Correct          | Geen              |
| `app/api/internal/send-booking-confirmation/route.ts` | ⚠️ Lokale definitie | **CORRIGEREN**    |
| `supabase/functions/webhook-stripe/index.ts`          | ✅ Lokaal (OK)      | Geen              |
| `ANALYSIS_PILGRIM_ACTIVATION.md`                      | 📄 Documentatie     | Optioneel updaten |

---

## 🎯 Aanbevolen Acties

### Actie 1: Corrigeer `app/api/internal/send-booking-confirmation/route.ts`

**Wijzigingen:**

1. Voeg import toe: `import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding';`
2. Verwijder lokale `DEFAULT_BRANDING` definitie (regel 23-30)
3. Verwijder lokale `normalizeColor` functie (regel 36-69)

**Voordelen:**

- Code duplicatie wordt voorkomen
- Consistentie met andere bestanden
- Eén bron van waarheid voor `DEFAULT_BRANDING`

---

## ✅ Conclusie

**Totaal aantal bestanden dat gecontroleerd moet worden:** 1

- ✅ `app/api/auth/send-organizer-activation/route.ts` - Al correct
- ⚠️ `app/api/internal/send-booking-confirmation/route.ts` - **Moet worden gecorrigeerd**
- ✅ `supabase/functions/webhook-stripe/index.ts` - Lokaal is correct (Edge Function)

**Resultaat:** Slechts **1 bestand** moet worden gecorrigeerd om alle imports consistent te maken.
