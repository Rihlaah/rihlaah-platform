-- Add sample trips data for testing
-- Note: Replace 'YOUR_ORGANISATIE_ID' with an actual organisation ID from your organisaties table

-- First, let's get an existing organisation ID (replace with actual ID)
-- You can find this by running: SELECT id FROM public.organisaties LIMIT 1;

-- Sample trips data (replace 'YOUR_ORGANISATIE_ID' with actual organisation ID)
INSERT INTO public.trips (
    organisatie_id,
    reisnaam,
    reiscode,
    aantal_dagen,
    status,
    startdatum,
    einddatum,
    beschrijving,
    groepen_count,
    pelgrims_count,
    begeleiders_info
) VALUES 
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah december 2025',
    'UMR202512',
    22,
    'gepland',
    '2025-12-01',
    '2025-12-22',
    'Een prachtige Umrah reis tijdens de winterperiode met bezoek aan Mekka en Medina.',
    2,
    16,
    'Redouan, Achraf'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah november 2025',
    'UMR202511',
    10,
    'gepland',
    '2025-11-20',
    '2025-11-29',
    'Korte Umrah reis in november met focus op spirituele verdieping.',
    1,
    8,
    'Achraf'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah Herfstvakantie 2025 (noord)',
    'UMR202510N',
    11,
    'gepland',
    '2025-10-16',
    '2025-10-26',
    'Herfstvakantie Umrah reis voor deelnemers uit het noorden van Nederland.',
    1,
    48,
    'Mounir'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah Herfstvakantie 2025 (zuid)',
    'UMR202510Z',
    11,
    'gepland',
    '2025-10-09',
    '2025-10-19',
    'Herfstvakantie Umrah reis voor deelnemers uit het zuiden van Nederland.',
    1,
    46,
    'Yahia'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah augustus 2025 - 10 dagen',
    'UMR202508A',
    10,
    'op_reis',
    '2025-08-14',
    '2025-08-26',
    'Zomervakantie Umrah reis van 10 dagen met uitgebreid programma.',
    1,
    39,
    'Ismaël'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah augustus 2025 - 14 dagen',
    'UMR202508B',
    14,
    'op_reis',
    '2025-08-10',
    '2025-08-24',
    'Uitgebreide zomervakantie Umrah reis van 14 dagen.',
    1,
    43,
    'Redouan'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah meivakantie 2025 - 10 dagen',
    'UMR202505',
    10,
    'gearchiveerd',
    '2025-04-25',
    '2025-05-04',
    'Meivakantie Umrah reis die succesvol is afgerond.',
    2,
    86,
    'Mounir'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah Ramadan 2025 - 10 dagen',
    'UMR202503A',
    10,
    'gearchiveerd',
    '2025-03-12',
    '2025-03-22',
    'Ramadan Umrah reis van 10 dagen, succesvol afgerond.',
    2,
    90,
    'Achraf & Mounir'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah Ramadan 2025 - 15 dagen',
    'UMR202503B',
    15,
    'gearchiveerd',
    '2025-03-15',
    '2025-03-31',
    'Uitgebreide Ramadan Umrah reis van 15 dagen.',
    1,
    39,
    'Ismaël'
),
(
    'YOUR_ORGANISATIE_ID', -- Replace with actual organisation ID
    'Umrah Ramadan 2025 - 30 dagen',
    'UMR202503C',
    30,
    'gearchiveerd',
    '2025-03-01',
    '2025-03-31',
    'Volledige Ramadan Umrah reis van 30 dagen.',
    1,
    37,
    'Redouan'
);

-- Add comment
COMMENT ON TABLE public.trips IS 'Sample trips data added for testing the reizen page functionality';
