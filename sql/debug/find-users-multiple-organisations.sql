-- Query: Vind gebruikers die behoren tot meerdere organisaties
-- 
-- Deze query toont gebruikers die meerdere public.users records hebben
-- (verschillende organisatie_id voor dezelfde auth_user_id)
--
-- Resultaat bevat: voornaam, achternaam, email, organisatie_id, role

-- Optie 1: Gebruik GROUP BY met HAVING om gebruikers met meerdere organisaties te vinden
SELECT 
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.organisatie_id,
    o.bedrijfsnaam AS organisatie_naam,
    u.role,
    u.status,
    u.created_at
FROM public.users u
LEFT JOIN public.organisaties o ON o.id = u.organisatie_id
WHERE u.auth_user_id IN (
    -- Subquery: vind auth_user_id's die bij meerdere organisaties horen
    SELECT auth_user_id
    FROM public.users
    WHERE auth_user_id IS NOT NULL
      AND organisatie_id IS NOT NULL  -- Excludeer admins (geen organisatie_id)
    GROUP BY auth_user_id
    HAVING COUNT(DISTINCT organisatie_id) > 1
)
ORDER BY u.auth_user_id, u.organisatie_id;

-- Optie 2: Uitgebreidere versie met totaal aantal organisaties per gebruiker
SELECT 
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.organisatie_id,
    o.bedrijfsnaam AS organisatie_naam,
    u.role,
    u.status,
    COUNT(*) OVER (PARTITION BY u.auth_user_id) AS totaal_organisaties,
    u.created_at
FROM public.users u
LEFT JOIN public.organisaties o ON o.id = u.organisatie_id
WHERE u.auth_user_id IN (
    SELECT auth_user_id
    FROM public.users
    WHERE auth_user_id IS NOT NULL
      AND organisatie_id IS NOT NULL
    GROUP BY auth_user_id
    HAVING COUNT(DISTINCT organisatie_id) > 1
)
ORDER BY u.auth_user_id, u.organisatie_id;

-- Optie 3: Samenvatting per gebruiker (gegroepeerd)
SELECT 
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    COUNT(DISTINCT u.organisatie_id) AS aantal_organisaties,
    STRING_AGG(DISTINCT o.bedrijfsnaam, ', ' ORDER BY o.bedrijfsnaam) AS organisatie_namen,
    STRING_AGG(DISTINCT u.role::text, ', ' ORDER BY u.role::text) AS rollen,
    STRING_AGG(DISTINCT u.status, ', ' ORDER BY u.status) AS statussen
FROM public.users u
LEFT JOIN public.organisaties o ON o.id = u.organisatie_id
WHERE u.auth_user_id IS NOT NULL
  AND u.organisatie_id IS NOT NULL
GROUP BY u.auth_user_id, u.voornaam, u.achternaam, u.email
HAVING COUNT(DISTINCT u.organisatie_id) > 1
ORDER BY aantal_organisaties DESC, u.voornaam, u.achternaam;

