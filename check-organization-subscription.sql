-- Check organization subscription for Umrah Travel
-- Replace 'ORGANISATIE_ID' with the actual organization ID

-- First, let's find the organization ID for Umrah Travel
SELECT id, bedrijfsnaam, status 
FROM public.organisaties 
WHERE bedrijfsnaam ILIKE '%umrah%' OR bedrijfsnaam ILIKE '%travel%';

-- Then check if there's an active subscription for this organization
-- Replace 'ORGANISATIE_ID' with the ID from the query above
SELECT 
    os.id,
    os.organisatie_id,
    os.plan_id,
    os.start_datum,
    os.eind_datum,
    os.status,
    sp.naam as plan_naam,
    sp.organisatoren,
    sp.actieve_reizen
FROM public.organization_subscriptions os
JOIN public.subscription_plans sp ON os.plan_id = sp.id
WHERE os.organisatie_id = 'ORGANISATIE_ID'  -- Replace with actual ID
AND os.status = 'actief'
ORDER BY os.start_datum DESC;

-- Check all subscriptions for this organization (including inactive ones)
SELECT 
    os.id,
    os.organisatie_id,
    os.plan_id,
    os.start_datum,
    os.eind_datum,
    os.status,
    sp.naam as plan_naam,
    sp.organisatoren,
    sp.actieve_reizen
FROM public.organization_subscriptions os
JOIN public.subscription_plans sp ON os.plan_id = sp.id
WHERE os.organisatie_id = 'ORGANISATIE_ID'  -- Replace with actual ID
ORDER BY os.start_datum DESC;

-- Check all available subscription plans
SELECT id, naam, prijs, organisatoren, actieve_reizen, email_support, support_24_7
FROM public.subscription_plans
ORDER BY prijs;
