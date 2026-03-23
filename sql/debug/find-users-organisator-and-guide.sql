-- Query om alle gebruikers op te halen die zowel 'organisator' als 'guide' rol hebben
-- De role kolom is een text[] array, dus we controleren of beide rollen aanwezig zijn

SELECT
    u.id,
    u.auth_user_id,
    u.voornaam,
    u.achternaam,
    u.email,
    u.role,
    u.status,
    u.organisatie_id,
    o.bedrijfsnaam AS organisatie_naam,
    u.created_at,
    u.updated_at
FROM
    public.users u
LEFT JOIN
    public.organisaties o ON u.organisatie_id = o.id
WHERE
    -- Controleren of role array zowel 'organisator' als 'guide' bevat
    u.role @> ARRAY['organisator', 'guide']::text[]
    -- Exclude admins (die hebben organisatie_id = NULL)
    AND u.organisatie_id IS NOT NULL
ORDER BY
    u.organisatie_id, u.achternaam, u.voornaam;

-- Alternatieve query met expliciete checks (als je meer controle wilt):
-- WHERE
--     'organisator' = ANY(u.role)
--     AND 'guide' = ANY(u.role)
--     AND u.organisatie_id IS NOT NULL

