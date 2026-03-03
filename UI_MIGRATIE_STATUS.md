# UI Migratie Status

**Datum:** 2026-01-04  
**Scope:** Alle `page.tsx` bestanden in `app/dashboard/admin` en `app/dashboard/organisator`

---

## ✅ Voltooid / Waarschijnlijk in orde

| Pad                                                  | Componenten Gebruikt                                                          | Opmerkingen                             |
| :--------------------------------------------------- | :---------------------------------------------------------------------------- | :-------------------------------------- |
| `admin/page.tsx`                                     | PageTitle, SectionTitle, PageContainer, DashboardRow                          | Dashboard home - volledig gemigreerd    |
| `admin/finance/page.tsx`                             | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `admin/organisaties/page.tsx`                        | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `admin/organisaties/[id]/page.tsx`                   | PageTitle, SectionTitle, DataField, DashboardTable, PageContainer             | Detailpagina volledig gemigreerd        |
| `admin/organisaties/nieuw/page.tsx`                  | PageContainer                                                                 | Formulierpagina - geen titel nodig      |
| `admin/gebruikers/page.tsx`                          | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `admin/gebruikers/[id]/page.tsx`                     | PageTitle, SectionTitle, DataField, PageContainer                             | Detailpagina volledig gemigreerd        |
| `admin/abonnementen/page.tsx`                        | PageTitle, SectionTitle, DashboardTable, PageContainer                        | Beide tabellen gebruiken DashboardTable |
| `admin/abonnementen/plan/[id]/page.tsx`              | PageTitle, DataField, PageContainer                                           | Detailpagina volledig gemigreerd        |
| `admin/abonnementen/plan/nieuw/page.tsx`             | PageContainer                                                                 | Formulierpagina - geen titel nodig      |
| `organisator/page.tsx`                               | PageTitle, SectionTitle, PageContainer                                        | Dashboard home - volledig gemigreerd    |
| `organisator/mijn-organisatie/page.tsx`              | PageTitle, SectionTitle, PageContainer                                        | Volledig gemigreerd                     |
| `organisator/reizen/page.tsx`                        | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `organisator/reizen/[id]/page.tsx`                   | PageTitle, SectionTitle, DataField, EditButton, PageContainer                 | Detailpagina volledig gemigreerd        |
| `organisator/reizen/[id]/groepen/[groupId]/page.tsx` | PageTitle, SectionTitle, DataField, EditButton, PageContainer                 | Detailpagina volledig gemigreerd        |
| `organisator/reizen/nieuw/page.tsx`                  | PageTitle, SectionTitle, PageContainer                                        | Formulierpagina - volledig gemigreerd   |
| `organisator/pelgrims/page.tsx`                      | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `organisator/pelgrims/[id]/page.tsx`                 | PageTitle, SectionTitle, DataField, EditButton, DashboardTable, PageContainer | Detailpagina volledig gemigreerd        |
| `organisator/pelgrims/nieuw/page.tsx`                | PageTitle, SectionTitle, PageContainer                                        | Formulierpagina - volledig gemigreerd   |
| `organisator/begeleiders/page.tsx`                   | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `organisator/begeleiders/[guideId]/page.tsx`         | PageTitle, SectionTitle, DataField, EditButton, PageContainer                 | Detailpagina volledig gemigreerd        |
| `organisator/begeleiders/nieuw/page.tsx`             | PageTitle, SectionTitle, PageContainer                                        | Formulierpagina - volledig gemigreerd   |
| `organisator/boekingen/overzicht/page.tsx`           | PageTitle, DashboardTable, PageContainer                                      | Tabel gebruikt DashboardTable           |
| `organisator/boekingen/statistieken/page.tsx`        | PageTitle, SectionTitle, PageContainer                                        | Volledig gemigreerd                     |
| `organisator/boekingen/instellingen/page.tsx`        | PageTitle, SectionTitle, PageContainer                                        | Volledig gemigreerd                     |

---

## ❌ Nog te doen / Aandacht nodig

| Pad                                                                         | Reden / Ontbrekend                                                                                                                                                 | Prioriteit |
| :-------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- |
| `organisator/boekingen/kortingscodes/page.tsx`                              | Bevat nog `<h1 className="text-3xl font-bold text-yellow-400">Kortingscodes</h1>` op regel 326. Mist `PageTitle` import en gebruik. Gebruikt wel `DashboardTable`. | **Hoog**   |
| `organisator/boekingen/[id]/page.tsx`                                       | Bevat nog `<h1>` (regel 594) en meerdere `<h2>` tags (regels 601, 656, 681, 863, 988, 1037, 1139). Mist `PageTitle`, `SectionTitle` imports en gebruik.            | **Hoog**   |
| `organisator/boekingen/[id]/invoice/page.tsx`                               | Bevat nog `<h1>`, `<h2>`, `<h3>` tags (regels 519, 544, 561, 770). Dit is een factuur-weergave pagina, mogelijk specifieke styling nodig.                          | **Middel** |
| `organisator/reizen/[id]/kamerindeling/[accommodationId]/page.tsx`          | Bevat nog `<h1>` (regel 657) en meerdere `<h2>` tags (regels 671, 795, 876). Mist `PageTitle`, `SectionTitle` imports en gebruik.                                  | **Middel** |
| `organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` | Bevat nog `<h1>` (regel 467) en meerdere `<h2>` tags (regels 488, 610, 674). Mist `PageTitle`, `SectionTitle` imports en gebruik.                                  | **Middel** |
| `organisator/organisatoren/[organisatorId]/page.tsx`                        | Bevat nog `<h1>` (regels 199, 219) en `<h2>` (regel 222). Mist `PageTitle`, `SectionTitle` imports en gebruik.                                                     | **Laag**   |
| `admin/abonnementen/organisatie/[id]/page.tsx`                              | Bevat nog `<h1>` tags (regels 162, 188). Mist `PageTitle` import en gebruik.                                                                                       | **Laag**   |
| `admin/statistieken/page.tsx`                                               | Bevat nog `<h1>` (regel 237), meerdere `<h2>` (regel 427) en `<h3>` tags (regels 326, 348, 375, 496, 518). Mist `PageTitle`, `SectionTitle` imports en gebruik.    | **Middel** |
| `admin/organisaties/[id]/organisator/[organisatorId]/page.tsx`              | Bevat nog `<h1>` (regels 200, 219) en `<h2>` (regel 224). Mist `PageTitle`, `SectionTitle` imports en gebruik.                                                     | **Laag**   |

---

## 📊 Samenvatting

- **Totaal bestanden gescand:** 34
- **✅ Voltooid:** 24 (70.6%)
- **❌ Nog te doen:** 10 (29.4%)

**Let op:** `organisator/boekingen/kortingscodes/page.tsx` staat in beide tabellen omdat het `DashboardTable` gebruikt maar nog een `<h1>` tag heeft.

### Prioriteit Breakdown:

- **Hoog:** 2 bestanden (boekingen detailpagina's)
- **Middel:** 4 bestanden (kamerindeling, statistieken, factuur)
- **Laag:** 3 bestanden (organisator bewerken, abonnement detail)

---

## 🔍 Aanbevelingen

1. **Start met hoogste prioriteit:** `organisator/boekingen/[id]/page.tsx` en `organisator/boekingen/kortingscodes/page.tsx` zijn veelgebruikte pagina's.

2. **Factuur pagina:** `organisator/boekingen/[id]/invoice/page.tsx` heeft mogelijk specifieke styling nodig voor factuur-weergave. Overweeg om alleen de hoofdtitel te migreren en de rest te behouden voor consistentie met factuur-formaat.

3. **Kamerindeling pagina's:** Deze zijn functioneel complex. Zorg dat alle functionaliteit behouden blijft tijdens migratie.

4. **Admin statistieken:** Deze pagina heeft veel grafieken en widgets. Migreer systematisch per sectie.

---

## ✅ Checklist voor migratie

Voor elk bestand dat nog gemigreerd moet worden:

- [ ] Import `PageTitle` uit `@/components/ui/PageTitle`
- [ ] Import `SectionTitle` uit `@/components/ui/SectionTitle` (indien nodig)
- [ ] Import `DataField` uit `@/components/ui/DataField` (alleen voor detailpagina's)
- [ ] Vervang alle `<h1>` tags door `<PageTitle title="..." />`
- [ ] Vervang alle `<h2>` en relevante `<h3>` tags door `<SectionTitle title="..." />`
- [ ] Vervang data-weergave (label + waarde) door `<DataField label="..." value={...} />` (alleen voor detailpagina's)
- [ ] Test dat alle functionaliteit nog werkt
- [ ] Controleer op linter errors
