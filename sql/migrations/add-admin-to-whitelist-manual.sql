-- ============================================
-- Handmatig Admin Toevoegen aan Whitelist
-- ============================================
-- Gebruik dit script om een specifieke admin user toe te voegen aan de whitelist

-- Vervang de waarden hieronder met je admin gegevens
INSERT INTO public.admin_whitelist (auth_user_id, email, notes)
VALUES (
    'AUTH_USER_ID_HIER'::UUID, -- VERVANG MET AUTH USER ID
    'admin-email@example.com', -- VERVANG MET ADMIN EMAIL
    'Manually added to whitelist'
)
ON CONFLICT (auth_user_id) DO UPDATE SET
    email = EXCLUDED.email,
    notes = EXCLUDED.notes || ' (updated)';

-- Verificatie
SELECT 
    auth_user_id,
    email,
    created_at,
    notes
FROM public.admin_whitelist
WHERE auth_user_id = 'AUTH_USER_ID_HIER'::UUID; -- VERVANG MET AUTH USER ID

