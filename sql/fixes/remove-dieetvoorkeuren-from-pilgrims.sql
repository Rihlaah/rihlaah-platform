-- Remove dieetvoorkeuren column from pilgrims table
ALTER TABLE public.pilgrims DROP COLUMN IF EXISTS dieetvoorkeuren;
