-- ============================================
-- Remove accountstatus column from pilgrims table
-- ============================================
-- 
-- WAARSCHUWING: Voer dit alleen uit na:
-- 1. ✅ Database backup gemaakt (Fase 0)
-- 2. ✅ Data analyse uitgevoerd - geen inconsistenties (Fase 1)
-- 3. ✅ Code aanpassingen voltooid (Fase 2)
-- 4. ✅ Alle tests geslaagd (Fase 4)
--
-- Dit script verwijdert de accountstatus kolom uit de pilgrims tabel.
-- Status wordt nu volledig beheerd via users.status kolom.

-- ============================================
-- Stap 1: Verifieer dat de kolom bestaat
-- ============================================
SELECT 
    column_name,
    data_type,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND column_name = 'accountstatus';

-- Deze query moet 1 row teruggeven met informatie over de accountstatus kolom
-- Als deze 0 rows teruggeeft, bestaat de kolom al niet meer

-- ============================================
-- Stap 2: Verifieer dat er geen actieve code meer accountstatus gebruikt
-- ============================================
-- Controleer of er nog pelgrims zijn met verschillende accountstatus waarden
-- (Dit is alleen voor informatie - we gaan de kolom toch verwijderen)
SELECT 
    accountstatus,
    COUNT(*) as count
FROM pilgrims
GROUP BY accountstatus
ORDER BY accountstatus;

-- ============================================
-- Stap 3: Verwijder de kolom
-- ============================================
-- Let op: Deze actie is ONOMKEERBAAR zonder database backup restore
ALTER TABLE public.pilgrims 
DROP COLUMN IF EXISTS accountstatus;

-- ============================================
-- Stap 4: Verifieer dat de kolom is verwijderd
-- ============================================
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND column_name = 'accountstatus';

-- Deze query moet 0 rows teruggeven (kolom bestaat niet meer)

-- ============================================
-- Stap 5: Verifieer dat de constraint automatisch is verwijderd
-- ============================================
SELECT 
    constraint_name,
    constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'public'
  AND table_name = 'pilgrims'
  AND constraint_name LIKE '%accountstatus%';

-- Deze query moet 0 rows teruggeven (constraint is automatisch verwijderd)

-- ============================================
-- Stap 6: Verifieer dat de tabel nog steeds werkt
-- ============================================
-- Test query om te verifiëren dat de tabel nog steeds correct werkt
SELECT 
    id,
    voornaam,
    achternaam,
    email,
    auth_user_id
FROM pilgrims
LIMIT 5;

-- Deze query moet zonder errors werken

-- ============================================
-- SUCCES!
-- ============================================
-- De accountstatus kolom is succesvol verwijderd.
-- Alle status management gebeurt nu via users.status.
--
-- Volgende stappen:
-- 1. Test de applicatie om te verifiëren dat alles nog werkt
-- 2. Commit de wijzigingen naar git
-- 3. Merge naar main branch

