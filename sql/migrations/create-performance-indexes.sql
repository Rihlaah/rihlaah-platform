-- Stap B.4: Performance Indexen (indien ontbreken)
-- Dit script voegt indexen toe voor veelgebruikte queries

-- Indexen voor organisatie_id (indien ontbreken)
CREATE INDEX IF NOT EXISTS idx_users_organisatie_id ON public.users(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_pilgrims_organisatie_id ON public.pilgrims(organisatie_id);
CREATE INDEX IF NOT EXISTS idx_guides_organisatie_id ON public.guides(organisatie_id);

-- Indexen voor auth_user_id (indien ontbreken)
CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_pilgrims_auth_user_id ON public.pilgrims(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_guides_auth_user_id ON public.guides(auth_user_id);

-- Composite index voor veelgebruikte queries (organisatie + auth_user_id)
CREATE INDEX IF NOT EXISTS idx_users_org_auth ON public.users(organisatie_id, auth_user_id);
CREATE INDEX IF NOT EXISTS idx_pilgrims_org_auth ON public.pilgrims(organisatie_id, auth_user_id);
CREATE INDEX IF NOT EXISTS idx_guides_org_auth ON public.guides(organisatie_id, auth_user_id);

-- Verificatie: Check welke indexen zijn aangemaakt
SELECT 
    indexname,
    tablename,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides')
  AND (
    indexname LIKE 'idx_%organisatie_id%'
    OR indexname LIKE 'idx_%auth_user_id%'
    OR indexname LIKE 'idx_%org_auth%'
  )
ORDER BY tablename, indexname;

-- Test query performance (vervang met echte IDs)
-- EXPLAIN ANALYZE
-- SELECT * FROM public.users 
-- WHERE organisatie_id = 'some-org-id' AND auth_user_id = 'some-auth-id';
-- Moet "Index Scan" tonen in plaats van "Seq Scan"

