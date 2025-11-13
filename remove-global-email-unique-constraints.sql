-- Verwijder globale unique constraints op email (zonder organisatie_id)
-- Deze conflicteren met het multi-org model waar email uniek moet zijn per organisatie

-- Verwijder users_email_key constraint (globale unique constraint op email)
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_email_key;

-- Check of er nog andere globale unique constraints op email zijn
-- (pilgrims en guides hebben normaal gesproken geen globale unique op email)
ALTER TABLE public.pilgrims DROP CONSTRAINT IF EXISTS pilgrims_email_key;
ALTER TABLE public.guides DROP CONSTRAINT IF EXISTS guides_email_key;

-- Verificatie: Check of globale unique constraints zijn verwijderd
SELECT 
    indexname,
    indexdef,
    tablename
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides')
  AND (
    indexdef LIKE '%UNIQUE%' 
    AND (
      indexdef LIKE '%(email)%' 
      OR indexdef LIKE '%(lower(email))%'
    )
    AND indexdef NOT LIKE '%organisatie_id%'
  )
ORDER BY tablename, indexname;
-- Deze query moet 0 rows teruggeven (geen globale unique constraints meer)

