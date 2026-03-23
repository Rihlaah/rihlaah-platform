-- Check of er globale unique constraints op email bestaan die conflicteren
-- met het multi-org model (waar email uniek moet zijn per organisatie)

-- Check unique constraints/indexen op alleen email (zonder organisatie_id)
SELECT 
    indexname,
    indexdef,
    tablename,
    CASE 
        WHEN indexdef LIKE '%UNIQUE%' THEN 'UNIQUE - MOET VERWIJDERD WORDEN'
        ELSE 'NON-UNIQUE - OK'
    END AS status
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('users', 'pilgrims', 'guides')
  AND (
    indexdef LIKE '%(email)%' 
    OR indexdef LIKE '%(lower(email))%'
  )
  AND indexdef NOT LIKE '%organisatie_id%'
ORDER BY tablename, indexname;

-- Als users_email_key wordt getoond als UNIQUE, moet deze worden verwijderd
-- omdat dit een globale unique constraint is die conflicteert met multi-org model

