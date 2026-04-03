/**
 * Create a new auth user (admin function)
 * This calls the API route which has access to the service role key
 */
export async function createAuthUser(
  email: string,
  password: string = 'TempPassword123!',
): Promise<string> {
  try {
    console.log('Creating auth user for:', email);

    const response = await fetch('/api/auth/create-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error('Error creating auth user:', result.error);
      throw new Error(result.error || 'Failed to create auth user');
    }

    if (!result.userId) {
      throw new Error('No user ID returned from auth user creation');
    }

    console.log('Auth user created successfully:', result.userId);
    return result.userId;
  } catch (error) {
    console.error('Exception creating auth user:', error);
    throw error;
  }
}

/**
 * Delete an auth user (admin function)
 * This calls the API route which has access to the service role key
 */
export async function deleteAuthUser(email: string): Promise<void> {
  try {
    console.log('Deleting auth user for:', email);

    const response = await fetch('/api/auth/delete-user', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error('Error deleting auth user:', result.error);
      throw new Error(result.error || 'Failed to delete auth user');
    }

    console.log('Auth user deleted successfully');
  } catch (error) {
    console.error('Exception deleting auth user:', error);
    throw error;
  }
}
