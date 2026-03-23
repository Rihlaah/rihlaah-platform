-- ============================================
-- Debug: Trip Limit Issue
-- ============================================
-- Dit script helpt om te achterhalen waarom de trip limit check faalt

-- Test 1: Check organization subscription
SELECT 
    os.id AS subscription_id,
    os.organisatie_id,
    os.plan_id,
    os.status AS subscription_status,
    os.start_datum,
    os.eind_datum,
    sp.id AS plan_id_from_join,
    sp.naam AS plan_naam,
    sp.actieve_reizen,
    sp.organisatoren
FROM organization_subscriptions os
LEFT JOIN subscription_plans sp ON os.plan_id = sp.id
WHERE os.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'
ORDER BY os.start_datum DESC;

-- Test 2: Check actieve trips count
SELECT 
    COUNT(*) AS actieve_trips_count,
    status,
    COUNT(*) FILTER (WHERE status IN ('op_reis', 'gepland')) AS actieve_trips
FROM trips
WHERE organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'
GROUP BY status;

-- Test 3: Simuleer de query die getLimitsForOrganisatie gebruikt
-- (Dit is de exacte query die Supabase zou moeten uitvoeren)
SELECT 
    os.plan_id,
    os.status,
    sp.organisatoren,
    sp.actieve_reizen
FROM organization_subscriptions os
INNER JOIN subscription_plans sp ON os.plan_id = sp.id
WHERE os.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'
  AND os.status = 'actief'
ORDER BY os.start_datum DESC
LIMIT 1;

-- Test 4: Check of er meerdere subscriptions zijn
SELECT 
    os.id,
    os.organisatie_id,
    os.plan_id,
    os.status,
    os.start_datum,
    os.eind_datum,
    sp.naam AS plan_naam,
    sp.actieve_reizen
FROM organization_subscriptions os
LEFT JOIN subscription_plans sp ON os.plan_id = sp.id
WHERE os.organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'
ORDER BY os.start_datum DESC;

-- Test 5: Check actieve trips in detail
SELECT 
    id,
    reisnaam,
    status,
    startdatum,
    einddatum
FROM trips
WHERE organisatie_id = '5a415c4b-e327-4056-a504-7f3e55c7e19c'
  AND status IN ('op_reis', 'gepland')
ORDER BY startdatum DESC;

