-- Fix existing trips that have max_groepsgrootte = 0
-- This script updates trips to use the organization's default max_groepsgrootte

-- First, let's see which trips have max_groepsgrootte = 0
SELECT 
    t.id,
    t.reisnaam,
    t.max_groepsgrootte,
    o.bedrijfsnaam as organisatie_naam,
    ts.max_groepsgrootte as settings_max_groepsgrootte
FROM trips t
JOIN organisaties o ON t.organisatie_id = o.id
LEFT JOIN trip_settings ts ON t.organisatie_id = ts.organisatie_id
WHERE t.max_groepsgrootte = 0 OR t.max_groepsgrootte IS NULL;

-- Update trips to use the organization's default max_groepsgrootte
UPDATE trips 
SET 
    max_groepsgrootte = COALESCE(ts.max_groepsgrootte, 15),
    reis_publiceren_op_site = true, -- Default value (not in trip_settings)
    pushbericht_reisschema_wijziging = COALESCE(ts.pushbericht_reisschema_wijziging, true),
    toon_reisschema_dagen_voor_vertrek = COALESCE(ts.toon_reisschema_dagen_voor_vertrek, 7),
    stuur_survey_dagen_na_reis = COALESCE(ts.stuur_survey_dagen_na_reis, 1),
    updated_at = NOW()
FROM trip_settings ts
WHERE trips.organisatie_id = ts.organisatie_id
AND (trips.max_groepsgrootte = 0 OR trips.max_groepsgrootte IS NULL);

-- For organizations without trip_settings, use default values
UPDATE trips 
SET 
    max_groepsgrootte = 15,
    reis_publiceren_op_site = true,
    pushbericht_reisschema_wijziging = true,
    toon_reisschema_dagen_voor_vertrek = 7,
    stuur_survey_dagen_na_reis = 1,
    updated_at = NOW()
WHERE (max_groepsgrootte = 0 OR max_groepsgrootte IS NULL)
AND organisatie_id NOT IN (SELECT organisatie_id FROM trip_settings);

-- Verify the fix
SELECT 
    t.id,
    t.reisnaam,
    t.max_groepsgrootte,
    o.bedrijfsnaam as organisatie_naam
FROM trips t
JOIN organisaties o ON t.organisatie_id = o.id
ORDER BY t.created_at DESC;
