/**
 * Backward-compatible re-export shim.
 *
 * All domain repositories now live in src/lib/repositories/.
 * Consuming files can continue to import from '@/lib/database'
 * until they are updated to import directly from '@/lib/repositories'.
 */
export * from '@/lib/repositories';
export { getSupabaseAdmin } from '@/lib/supabase/admin';
