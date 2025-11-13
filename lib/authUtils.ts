import { supabase } from './supabaseClient'
import { userService } from './database'
import { hasRole, getPrimaryRole } from './roleUtils'

/**
 * Update the last_login timestamp for the current user
 * This is called after successful authentication
 */
export async function updateLastLogin(): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      console.warn('No user found to update last_login')
      return
    }

    console.log('Updating last_login for user:', user.id)
    
    // Call the database function to update last_login
    const { error } = await supabase.rpc('update_user_last_login', {
      user_id: user.id
    })

    if (error) {
      console.error('Error updating last_login:', error)
    } else {
      console.log('Successfully updated last_login')
    }
  } catch (error) {
    console.error('Exception updating last_login:', error)
  }
}

/**
 * Check if the current user has the required role
 * Returns the user data if they have the role, null otherwise
 */
export async function checkUserRole(requiredRole: string): Promise<any | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      console.warn('No authenticated user found')
      return null
    }

    const dbUser = await userService.getById(user.id)
    
    if (!dbUser) {
      console.warn('User not found in database')
      return null
    }

    if (!hasRole(dbUser.role, requiredRole)) {
      console.warn(`User role '${dbUser.role}' does not match required role '${requiredRole}'`)
      return null
    }

    return dbUser
  } catch (error) {
    console.error('Error checking user role:', error)
    return null
  }
}

/**
 * Redirect user to appropriate dashboard based on their role
 */
export async function redirectToRoleDashboard(router: any): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      router.push("/login")
      return
    }

    const dbUser = await userService.getById(user.id)
    
    if (!dbUser) {
      router.push("/login")
      return
    }

    // Use primary role (first role in array) for routing
    const primaryRole = getPrimaryRole(dbUser.role)
    
    switch (primaryRole) {
      case 'admin':
        router.push("/dashboard/admin")
        break
      case 'organisator':
        router.push("/dashboard/organisator")
        break
      case 'guide':
        router.push("/dashboard/guide")
        break
      case 'pilgrim':
        router.push("/dashboard/pilgrim")
        break
      default:
        router.push("/login")
    }
  } catch (error) {
    console.error('Error redirecting to role dashboard:', error)
    router.push("/login")
  }
}