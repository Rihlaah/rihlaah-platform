// shim — remove when @/ alias is flipped to src/ in Step 5
// callers should migrate to: import { createSupabaseBrowserClient } from '@/lib/supabase'
import { createSupabaseBrowserClient } from '../src/lib/supabase/browser';

export const supabase = createSupabaseBrowserClient();
