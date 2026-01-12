-- ============================================
-- Add 'payment_failed' category to org_alerts
-- ============================================
-- This migration adds the new 'payment_failed' category to the 
-- org_alerts.category check constraint

-- Drop the existing constraint
ALTER TABLE public.org_alerts 
DROP CONSTRAINT IF EXISTS org_alerts_category_check;

-- Add the new constraint with 'payment_failed' included
ALTER TABLE public.org_alerts
ADD CONSTRAINT org_alerts_category_check 
CHECK (category IN ('financieel', 'operationeel', 'documentatie', 'systeem', 'payment_failed'));

-- Verify the constraint
SELECT 
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.org_alerts'::regclass
  AND conname = 'org_alerts_category_check';

