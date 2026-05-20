# Analyse: Verificatiestatus Documenten

**Datum:** 18 december 2025  
**Pagina:** `/dashboard/organisator/pelgrims/[id]`  
**Veld:** `Verificatiestatus documenten`

---

## 1. Databron

De waarde komt uit de **database kolom** `pilgrims.verificatiestatus_documenten`.

```sql
-- Schema definitie
verificatiestatus_documenten TEXT NOT NULL DEFAULT 'Incompleet'
CONSTRAINT "pilgrims_verificatiestatus_documenten_check"
  CHECK (verificatiestatus_documenten IN ('Compleet', 'Incompleet'))
```

**Toegestane waarden:**

- `'Compleet'`
- `'Incompleet'`

**Default waarde:** `'Incompleet'`

---

## 2. Weergave in UI

```typescript
// app/dashboard/organisator/pelgrims/[id]/page.tsx (regel 1822-1823)
<p className="text-sm font-medium text-gray-700 mb-1">Verificatiestatus documenten</p>
<p className="text-gray-900">{pilgrim.verificatiestatus_documenten}</p>
```

De waarde wordt **direct uit de database** getoond, zonder berekening of transformatie.

---

## 3. Hoe wordt de waarde initieel gezet?

| Situatie                                  | Waarde         | Bron                                           |
| ----------------------------------------- | -------------- | ---------------------------------------------- |
| **Nieuwe pelgrim (handmatig aangemaakt)** | `'Incompleet'` | Hardcoded default in `pelgrims/nieuw/page.tsx` |
| **Pelgrim import (Excel)**                | `'Incompleet'` | Database DEFAULT waarde                        |
| **Na boeking via website**                | `'Incompleet'` | Database DEFAULT waarde                        |

**Code referentie (handmatig aanmaken):**

```typescript
// app/dashboard/organisator/pelgrims/nieuw/page.tsx (regel 56)
verificatiestatus_documenten: 'Incompleet' as 'Compleet' | 'Incompleet',
```

---

## 4. Wordt de waarde automatisch bijgewerkt?

### ❌ NEE

Er is **geen automatische logica** die de status verandert naar `'Compleet'`.

**Onderzochte locaties:**

| Locatie                        | Resultaat                                     |
| ------------------------------ | --------------------------------------------- |
| Database triggers              | Geen gevonden                                 |
| RPC functies                   | Geen UPDATE op `verificatiestatus_documenten` |
| `process-completion` API route | Geen update van dit veld                      |
| Document upload handlers       | Geen update van dit veld                      |
| Cron jobs                      | Geen validatie van documenten                 |

---

## 5. Kan de organisator de status handmatig wijzigen?

### ❌ NEE

Er is geen UI-element om dit veld te bewerken:

- **Pelgrim detail pagina:** Alleen read-only weergave (`<p>` tag)
- **Pelgrim edit modal:** Veld niet aanwezig
- **Pelgrim nieuw formulier:** Wordt wel meegegeven, maar niet bewerkbaar

---

## 6. Vergelijking met Begeleiders

Bij begeleiders (`/dashboard/organisator/begeleiders/[guideId]`) is er een vergelijkbaar veld:

```typescript
// app/dashboard/organisator/begeleiders/[guideId]/page.tsx (regel 1413-1420)
<label className="block text-sm font-medium text-gray-700 mb-1">Verificatiestatus documenten</label>
<span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
  guide.documenten_verificatiestatus === 'compleet' ? 'bg-green-100 text-green-800' :
  guide.documenten_verificatiestatus === 'pending' ? 'bg-yellow-100 text-yellow-800' :
  'bg-red-100 text-red-800'
}`}>
```

**Verschil:** Bij begeleiders wordt de status visueel weergegeven met gekleurde badges, bij pelgrims is het plain text.

---

## 7. Conclusie

| Vraag                                       | Antwoord                              |
| ------------------------------------------- | ------------------------------------- |
| **Is het hardcoded?**                       | Nee, het komt uit de database         |
| **Wordt het berekend?**                     | Nee, het is een statische waarde      |
| **Kan het veranderen?**                     | Alleen via directe database wijziging |
| **Huidige waarde voor bijna alle pelgrims** | `'Incompleet'` (database default)     |
| **Feature status**                          | Onvolledig geïmplementeerd            |

---

## 8. Mogelijke Verbeteringen (Niet Geïmplementeerd)

### Optie A: Automatische Verificatie

Maak een trigger of cron job die controleert of documenten compleet zijn:

```sql
-- Pseudo-logica
IF EXISTS (
  SELECT 1 FROM pilgrim_documents
  WHERE pilgrim_id = X
  AND document_type = 'passport'
) THEN
  UPDATE pilgrims SET verificatiestatus_documenten = 'Compleet'
END IF;
```

### Optie B: Handmatige Override

Voeg een dropdown toe aan de pelgrim detail/edit pagina:

```tsx
<select value={pilgrim.verificatiestatus_documenten} onChange={...}>
  <option value="Incompleet">Incompleet</option>
  <option value="Compleet">Compleet</option>
</select>
```

### Optie C: Koppeling aan Document Uploads

Update status automatisch in `migrateDraftDocuments()` na succesvolle passport upload:

```typescript
// Na document migratie
await supabaseAdmin
  .from('pilgrims')
  .update({ verificatiestatus_documenten: 'Compleet' })
  .eq('id', pilgrimId);
```

---

## 9. Gerelateerde Bestanden

| Bestand                                             | Relevant voor                  |
| --------------------------------------------------- | ------------------------------ |
| `app/dashboard/organisator/pelgrims/[id]/page.tsx`  | UI weergave                    |
| `app/dashboard/organisator/pelgrims/nieuw/page.tsx` | Initiële waarde bij aanmaken   |
| `lib/types.ts`                                      | TypeScript interface definitie |
| `create-pilgrims-table.sql`                         | Database schema                |
| `backup_schema_v1_payments_completed.sql`           | Schema referentie              |
