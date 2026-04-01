// shim — remove when @/ alias is flipped to src/ in Step 5
// callers should migrate to: import { getSupabaseAdmin } from '@/lib/supabase'
import { getSupabaseAdmin } from '../src/lib/supabase/admin';

export const supabaseAdmin = getSupabaseAdmin();
