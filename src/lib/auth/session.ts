import { supabase } from '@/lib/supabase/client';

async function executeLastLoginUpdate(userId: string): Promise<void> {
  const { error } = await supabase.rpc('update_user_last_login', {
    user_id: userId,
  });

  if (error) {
    console.error('Error updating last_login:', error);
  }
}

export async function updateLastLogin(): Promise<void> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      console.warn('No user found to update last_login');
      return;
    }

    await executeLastLoginUpdate(user.id);
  } catch (error: unknown) {
    console.error('Exception updating last_login:', error);
  }
}
