-- ============================================
-- Analyse: Inconsistenties tussen pilgrims.accountstatus en users.status
-- ============================================
-- Doel: Vind alle pelgrims waar accountstatus en users.status niet overeenkomen
-- 
-- Mogelijke waarden:
-- - pilgrims.accountstatus: 'active', 'inactive', 'Actief', 'Inactief'
-- - users.status: 'actief', 'inactief', 'pending'

-- Query 1: Vind alle inconsistenties
SELECT 
    p.id as pilgrim_id,
    p.voornaam,
    p.achternaam,
    p.email,
    p.accountstatus as pilgrim_accountstatus,
    u.id as user_id,
    u.status as user_status,
    u.auth_user_id,
    CASE 
        WHEN p.accountstatus IN ('active', 'Actief') AND u.status != 'actief' THEN 'INCONSISTENT'
        WHEN p.accountstatus IN ('inactive', 'Inactief') AND u.status != 'inactief' THEN 'INCONSISTENT'
        ELSE 'CONSISTENT'
    END as consistency_status,
    CASE 
        WHEN p.accountstatus IN ('active', 'Actief') AND u.status != 'actief' THEN 
            'accountstatus is actief maar users.status is ' || u.status
        WHEN p.accountstatus IN ('inactive', 'Inactief') AND u.status != 'inactief' THEN 
            'accountstatus is inactief maar users.status is ' || u.status
        ELSE 'Consistent'
    END as inconsistency_description
FROM pilgrims p
JOIN users u ON p.auth_user_id = u.auth_user_id
WHERE 
    (p.accountstatus IN ('active', 'Actief') AND u.status != 'actief') OR
    (p.accountstatus IN ('inactive', 'Inactief') AND u.status != 'inactief')
ORDER BY consistency_status DESC, p.voornaam, p.achternaam;

-- Query 2: Overzicht van alle pelgrims en hun status (voor context)
SELECT 
    COUNT(*) as total_pilgrims,
    COUNT(CASE WHEN p.accountstatus IN ('active', 'Actief') THEN 1 END) as pilgrims_active_accountstatus,
    COUNT(CASE WHEN p.accountstatus IN ('inactive', 'Inactief') THEN 1 END) as pilgrims_inactive_accountstatus,
    COUNT(CASE WHEN u.status = 'actief' THEN 1 END) as users_active_status,
    COUNT(CASE WHEN u.status = 'inactief' THEN 1 END) as users_inactive_status,
    COUNT(CASE WHEN u.status = 'pending' THEN 1 END) as users_pending_status,
    COUNT(CASE WHEN 
        (p.accountstatus IN ('active', 'Actief') AND u.status = 'actief') OR
        (p.accountstatus IN ('inactive', 'Inactief') AND u.status = 'inactief')
    THEN 1 END) as consistent_count,
    COUNT(CASE WHEN 
        (p.accountstatus IN ('active', 'Actief') AND u.status != 'actief') OR
        (p.accountstatus IN ('inactive', 'Inactief') AND u.status != 'inactief')
    THEN 1 END) as inconsistent_count
FROM pilgrims p
JOIN users u ON p.auth_user_id = u.auth_user_id;

-- Query 3: Gedetailleerd overzicht per status combinatie
SELECT 
    p.accountstatus as pilgrim_accountstatus,
    u.status as user_status,
    COUNT(*) as count,
    STRING_AGG(p.email, ', ' ORDER BY p.email) as example_emails
FROM pilgrims p
JOIN users u ON p.auth_user_id = u.auth_user_id
GROUP BY p.accountstatus, u.status
ORDER BY p.accountstatus, u.status;

