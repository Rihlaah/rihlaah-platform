-- Stap B.3: Maak E-mail Uniek per Organisatie
-- Dit script maakt unique indexen aan zodat e-mail uniek is per organisatie (niet globaal)

-- Unique index voor users: e-mail uniek per organisatie
CREATE UNIQUE INDEX IF NOT EXISTS unique_user_email_per_org 
ON public.users (organisatie_id, lower(email));

-- Unique index voor pilgrims: e-mail uniek per organisatie
CREATE UNIQUE INDEX IF NOT EXISTS unique_pilgrim_email_per_org 
ON public.pilgrims (organisatie_id, lower(email));

-- Unique index voor guides: e-mail uniek per organisatie
CREATE UNIQUE INDEX IF NOT EXISTS unique_guide_email_per_org 
ON public.guides (organisatie_id, lower(email));

-- Verificatie: Check of indexen zijn aangemaakt
SELECT 
    indexname,
    indexdef,
    tablename
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides')
  AND indexname LIKE '%email%'
ORDER BY tablename, indexname;

-- Verwachte output: 3 indexen
-- - unique_user_email_per_org
-- - unique_pilgrim_email_per_org
-- - unique_guide_email_per_org

