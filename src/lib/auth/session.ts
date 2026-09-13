import { supabase } from '@/lib/supabase/client';

async function executeLastLoginUpdate(userId: string): Promise<void> {
  await supabase.rpc('update_user_last_login', {
    user_id: userId,
  });
}

export async function updateLastLogin(): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return;
    }

    await executeLastLoginUpdate(user.id);
  } catch {
    // intentionally ignored
  }
}
