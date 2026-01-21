-- ============================================
-- Fix group_pilgrims constraint
-- ============================================
-- This migration fixes the constraint on group_pilgrims to allow
-- pilgrims to be in groups for different trips, but prevents
-- duplicate assignments within the same group.

-- Step 1: Drop the existing global UNIQUE constraint on pilgrim_id
-- This constraint prevents a pilgrim from being in multiple groups
-- across different trips, which is incorrect behavior.
DO $$
BEGIN
    -- Check if the constraint exists before dropping
    IF EXISTS (
        SELECT 1 
        FROM pg_constraint 
        WHERE conname = 'group_pilgrims_pilgrim_id_key'
    ) THEN
        ALTER TABLE public.group_pilgrims 
        DROP CONSTRAINT group_pilgrims_pilgrim_id_key;
        
        RAISE NOTICE 'Dropped global UNIQUE constraint on pilgrim_id';
    ELSE
        RAISE NOTICE 'Global UNIQUE constraint on pilgrim_id does not exist, skipping';
    END IF;
END $$;

-- Step 2: Add a composite UNIQUE constraint on (group_id, pilgrim_id)
-- This ensures a pilgrim can only be in a group once, but allows
-- the same pilgrim to be in different groups for different trips.
DO $$
BEGIN
    -- Check if the constraint already exists
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_constraint 
        WHERE conname = 'group_pilgrims_group_id_pilgrim_id_key'
    ) THEN
        ALTER TABLE public.group_pilgrims 
        ADD CONSTRAINT group_pilgrims_group_id_pilgrim_id_key 
        UNIQUE (group_id, pilgrim_id);
        
        RAISE NOTICE 'Added composite UNIQUE constraint on (group_id, pilgrim_id)';
    ELSE
        RAISE NOTICE 'Composite UNIQUE constraint already exists, skipping';
    END IF;
END $$;

-- Step 3: Verify the changes
SELECT 
    'group_pilgrims constraints' as table_name,
    conname as constraint_name,
    pg_get_constraintdef(oid) as constraint_definition
FROM pg_constraint
WHERE conrelid = 'public.group_pilgrims'::regclass
    AND contype = 'u'  -- Unique constraints only
ORDER BY conname;
