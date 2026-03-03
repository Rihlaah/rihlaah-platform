# Uitleg: Waarom "Own Data" Policies een Probleem Kunnen Zijn

## Situatie

Een guide kan inderdaad in meerdere organisaties werken - dat is een **feature**, geen bug. Het probleem zit in **hoe RLS policies werken** in combinatie met **hoe de applicatie context werkt**.

## Het Scenario

### Stap 1: Guide werkt in 2 organisaties

```
Guide X (auth_user_id = 87f33bdc-...)
├── Guide record in Organisatie A (organisatie_id = A)
└── Guide record in Organisatie B (organisatie_id = B)
```

### Stap 2: Guide logt in via Organisatie A

- Applicatie haalt `public.users` record op voor Organisatie A
- Applicatie gebruikt `organisatie_id = A` voor alle queries
- **MAAR**: RLS policies worden **onafhankelijk** van applicatie queries geëvalueerd

### Stap 3: Guide bekijkt zijn profiel

**Applicatie query:**

```typescript
// Applicatie filtert op organisatie_id
const { data } = await supabase
  .from('guides')
  .select('*')
  .eq('auth_user_id', authUser.id)
  .eq('organisatie_id', currentOrganisatieId); // ✅ Filtert op organisatie
```

**RLS Policy evaluatie:**

```sql
-- Policy "Guides can view their own data"
USING (auth_user_id = auth.uid())
-- ❌ Checkt GEEN organisatie_id!
```

### Het Probleem

**RLS policies zijn de laatste verdedigingslinie**. Zelfs als de applicatie correct filtert, kan een gebruiker theoretisch:

1. **Directe database queries** uitvoeren (via SQL editor, API exploit, etc.)
2. **RLS policies omzeilen** als ze niet correct zijn geconfigureerd
3. **Data van andere organisaties zien** als RLS niet filtert

## Voorbeeld: Directe Database Query

Als een guide direct een query uitvoert (bijv. via Supabase SQL Editor of een API exploit):

```sql
-- Deze query wordt GEFILTERD door RLS
SELECT * FROM public.guides;

-- RLS Policy: "Guides can view their own data"
-- USING (auth_user_id = auth.uid())
-- ✅ Laat guide records zien met auth_user_id = 87f33bdc-...
-- ❌ Maar checkt NIET organisatie_id!
-- ❌ Dus guide ziet ALLE records (org A EN org B)!
```

## Is Dit Echt een Probleem?

**Het hangt af van je security requirements:**

### ✅ **GEEN probleem als:**

- Je vertrouwt volledig op applicatie-niveau filtering
- Gebruikers hebben geen directe database toegang
- Je accepteert dat een guide beide records kan zien (als feature)

### ❌ **WEL een probleem als:**

- Je wilt **defense in depth** (meerdere security lagen)
- Gebruikers kunnen directe database queries uitvoeren
- Organisaties moeten **volledig geïsoleerd** zijn op database niveau
- Je wilt voldoen aan **compliance requirements** (GDPR, etc.)

## De Oplossing

Update de "own data" policies om ook `organisatie_id` te checken:

```sql
-- HUIDIG (mogelijk onveilig):
CREATE POLICY "Guides can view their own data" ON public.guides
FOR SELECT USING (auth_user_id = auth.uid());
-- ❌ Laat guide ALLE records zien met zijn auth_user_id

-- AANGEPAST (veilig):
CREATE POLICY "Guides can view their own data" ON public.guides
FOR SELECT USING (
  auth_user_id = auth.uid()
  AND organisatie_id IN (
    SELECT organisatie_id FROM public.users
    WHERE auth_user_id = auth.uid()
  )
);
-- ✅ Laat guide alleen records zien van organisaties waar hij werkt
```

## Conclusie

**Het is geen probleem dat een guide in meerdere organisaties werkt** - dat is een feature.

**Het probleem is dat RLS policies niet filteren op `organisatie_id`**, wat betekent dat:

- Een guide theoretisch alle records met zijn `auth_user_id` kan zien
- Dit kan een security issue zijn als je volledige isolatie wilt op database niveau
- Dit kan een compliance issue zijn (GDPR: "data minimization")

**Aanbeveling**: Update de policies om ook `organisatie_id` te checken voor **defense in depth** en **volledige isolatie**.
