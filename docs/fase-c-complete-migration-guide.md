# Fase C: Complete Migratie Guide - Role naar Array

## ⚠️ BELANGRIJK: Volg deze stappen in volgorde!

### Stap 1: Backup maken

```bash
supabase db dump -f backup_before_fase_c_$(date +%Y%m%d_%H%M%S).sql
```

### Stap 2: Verwijder alle policies die `role` gebruiken

**Script:** `fase-c-drop-role-policies.sql`

- Dit script verwijdert dynamisch alle policies die de `role` kolom gebruiken
- Voer uit in Supabase SQL Editor
- Verificatie: Check of er 0 policies over zijn die `role` gebruiken

### Stap 3: Voer database migratie uit

**Script:** `fase-c-migrate-role-to-array.sql`

- Converteert `role` kolom van `text` naar `text[]`
- Voegt nieuwe constraint toe
- Maakt GIN index aan
- Verificatie: Check of `role` nu type `text[]` is

### Stap 4: Herstel policies met array support

**Script:** `fase-c-restore-role-policies.sql`

- ⚠️ **LET OP:** Dit script bevat alleen de belangrijkste policies (guides, activiteiten)
- Er zijn nog veel meer policies die aangepast moeten worden
- Alle policies moeten worden aangepast van:
  - `users.role = 'admin'` → `users.role && ARRAY['admin']::text[]`
  - `users.role = 'organisator'` → `users.role && ARRAY['organisator']::text[]`

### Stap 5: Testen

- Test of alle functionaliteit nog werkt
- Test of RLS policies correct werken
- Test of role checks werken

---

## Volledige Policy Restore

Het `fase-c-restore-role-policies.sql` script bevat alleen een voorbeeld van hoe policies moeten worden aangepast.

**Voor een volledige restore moet je:**

1. Alle policies uit de output van `fase-c-find-role-policies.sql` aanpassen
2. Elke `users.role = 'admin'` vervangen door `users.role && ARRAY['admin']::text[]`
3. Elke `users.role = 'organisator'` vervangen door `users.role && ARRAY['organisator']::text[]`
4. Elke `users.role = 'guide'` vervangen door `users.role && ARRAY['guide']::text[]`
5. Elke `users.role = 'pilgrim'` vervangen door `users.role && ARRAY['pilgrim']::text[]`

**Alternatief:** Je kunt ook een dynamisch script maken dat alle policies automatisch aanpast, maar dat is complexer.

---

## Rollback Plan

Als er problemen zijn:

1. Herstel database backup
2. Of gebruik het rollback script in `fase-c-migrate-role-to-array.sql`
