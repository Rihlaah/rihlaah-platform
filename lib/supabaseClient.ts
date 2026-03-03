import { createBrowserClient } from '@supabase/ssr';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

// createBrowserClient zorgt ervoor dat de sessie automatisch
// in cookies wordt opgeslagen in plaats van localStorage.
// Hierdoor kan de Middleware (en de server) de sessie ook zien.
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey);
