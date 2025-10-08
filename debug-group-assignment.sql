-- Debug script to check group assignment issues
-- Run this to see what's happening with groups and pilgrims

-- 1. Check if groups exist for the trip
SELECT 
    g.id,
    g.group_name,
    g.trip_id,
    g.guide_id,
    g.max_pilgrims,
    g.created_at
FROM groups g
WHERE g.trip_id = '5f4790a3-1882-424c-8e15-a00527aa2c27'  -- Replace with your trip ID
ORDER BY g.group_name;

-- 2. Check if pilgrims are linked to the trip
SELECT 
    tp.pilgrim_id,
    p.voornaam,
    p.achternaam,
    tp.trip_id
FROM trip_pilgrims tp
JOIN pilgrims p ON tp.pilgrim_id = p.id
WHERE tp.trip_id = '5f4790a3-1882-424c-8e15-a00527aa2c27'  -- Replace with your trip ID
ORDER BY p.voornaam;

-- 3. Check if pilgrims are assigned to groups
SELECT 
    gp.group_id,
    g.group_name,
    gp.pilgrim_id,
    p.voornaam,
    p.achternaam,
    gp.assigned_at
FROM group_pilgrims gp
JOIN groups g ON gp.group_id = g.id
JOIN pilgrims p ON gp.pilgrim_id = p.id
WHERE g.trip_id = '5f4790a3-1882-424c-8e15-a00527aa2c27'  -- Replace with your trip ID
ORDER BY g.group_name, p.voornaam;

-- 4. Check trip settings for max group size
SELECT 
    t.id,
    t.reisnaam,
    t.max_groepsgrootte,
    ts.max_groepsgrootte as settings_max_groepsgrootte
FROM trips t
LEFT JOIN trip_settings ts ON t.organisatie_id = ts.organisatie_id
WHERE t.id = '5f4790a3-1882-424c-8e15-a00527aa2c27';  -- Replace with your trip ID

-- 5. Count total pilgrims vs assigned pilgrims
SELECT 
    'Total pilgrims in trip' as description,
    COUNT(*) as count
FROM trip_pilgrims tp
WHERE tp.trip_id = '5f4790a3-1882-424c-8e15-a00527aa2c27'  -- Replace with your trip ID

UNION ALL

SELECT 
    'Pilgrims assigned to groups' as description,
    COUNT(*) as count
FROM group_pilgrims gp
JOIN groups g ON gp.group_id = g.id
WHERE g.trip_id = '5f4790a3-1882-424c-8e15-a00527aa2c27';  -- Replace with your trip ID
