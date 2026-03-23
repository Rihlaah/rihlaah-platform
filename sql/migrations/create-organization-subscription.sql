-- Create organization subscription for Umrah Travel
-- First, find the organization ID and Boost plan ID

-- Step 1: Find the organization ID for Umrah Travel
SELECT id, bedrijfsnaam, status 
FROM public.organisaties 
WHERE bedrijfsnaam ILIKE '%umrah%' OR bedrijfsnaam ILIKE '%travel%';

-- Step 2: Find the Boost plan ID
SELECT id, naam, prijs, organisatoren, actieve_reizen
FROM public.subscription_plans 
WHERE naam = 'Boost';

-- Step 3: Create the subscription (replace the IDs with actual values from above queries)
-- Replace 'ORGANISATIE_ID' with the organization ID from Step 1
-- Replace 'PLAN_ID' with the Boost plan ID from Step 2
INSERT INTO public.organization_subscriptions (
    organisatie_id,
    plan_id,
    start_datum,
    eind_datum,
    status
) VALUES (
    'ORGANISATIE_ID',  -- Replace with actual organization ID
    'PLAN_ID',         -- Replace with actual Boost plan ID
    '2025-10-03',      -- Start date
    '2026-10-03',      -- End date (1 year later)
    'actief'
);

-- Step 4: Verify the subscription was created
SELECT 
    os.id,
    os.organisatie_id,
    os.plan_id,
    os.start_datum,
    os.eind_datum,
    os.status,
    sp.naam as plan_naam,
    sp.organisatoren,
    sp.actieve_reizen,
    o.bedrijfsnaam
FROM public.organization_subscriptions os
JOIN public.subscription_plans sp ON os.plan_id = sp.id
JOIN public.organisaties o ON os.organisatie_id = o.id
WHERE os.organisatie_id = 'ORGANISATIE_ID'  -- Replace with actual organization ID
ORDER BY os.start_datum DESC;
