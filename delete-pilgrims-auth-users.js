// ============================================
// Delete Pilgrim Auth Users Script
// ============================================
// This script deletes auth users for pilgrims via Supabase Admin API
// Run this after running the SQL script

const { createClient } = require('@supabase/supabase-js');

// Supabase configuration
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY; // Service role key for admin operations

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase configuration. Please set:');
  console.error('- NEXT_PUBLIC_SUPABASE_URL');
  console.error('- SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

// Create admin client
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function deletePilgrimAuthUsers() {
  try {
    console.log('🔍 Fetching pilgrim auth user IDs...');
    
    // Get all pilgrim auth_user_ids from the database
    const { data: pilgrims, error: fetchError } = await supabaseAdmin
      .from('pilgrims')
      .select('auth_user_id')
      .not('auth_user_id', 'is', null);

    if (fetchError) {
      console.error('❌ Error fetching pilgrims:', fetchError);
      return;
    }

    if (!pilgrims || pilgrims.length === 0) {
      console.log('✅ No pilgrims found with auth_user_ids');
      return;
    }

    console.log(`📊 Found ${pilgrims.length} pilgrims with auth_user_ids`);

    // Delete each auth user
    let successCount = 0;
    let errorCount = 0;

    for (const pilgrim of pilgrims) {
      try {
        console.log(`🗑️  Deleting auth user: ${pilgrim.auth_user_id}`);
        
        const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(
          pilgrim.auth_user_id
        );

        if (deleteError) {
          console.error(`❌ Error deleting auth user ${pilgrim.auth_user_id}:`, deleteError);
          errorCount++;
        } else {
          console.log(`✅ Successfully deleted auth user: ${pilgrim.auth_user_id}`);
          successCount++;
        }
      } catch (error) {
        console.error(`❌ Exception deleting auth user ${pilgrim.auth_user_id}:`, error);
        errorCount++;
      }
    }

    console.log('\n📊 Deletion Summary:');
    console.log(`✅ Successfully deleted: ${successCount} auth users`);
    console.log(`❌ Failed to delete: ${errorCount} auth users`);
    console.log(`📊 Total processed: ${pilgrims.length} auth users`);

  } catch (error) {
    console.error('❌ Fatal error:', error);
  }
}

// Run the deletion
deletePilgrimAuthUsers();
