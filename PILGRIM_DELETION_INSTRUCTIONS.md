# Complete Pilgrim Deletion Instructions

This guide explains how to completely remove all pilgrims from the Rihlaah database.

## ⚠️ WARNING

**This operation is IRREVERSIBLE!** Make sure you have a complete backup of your database before proceeding.

## 📋 What Gets Deleted

The deletion process removes:

- All pilgrim records from `public.pilgrims`
- All pilgrim user records from `public.users` (role = 'pilgrim')
- All auth users from `auth.users` (pilgrim authentication)
- All pilgrim documents from `public.pilgrim_documents`
- All group assignments from `public.group_pilgrims`
- All trip assignments from `public.trip_pilgrims`

## 🚀 Step-by-Step Process

### Step 1: Backup Your Database

```bash
# Create a backup before proceeding
pg_dump your_database > backup_before_pilgrim_deletion.sql
```

### Step 2: Run the SQL Script

1. Open Supabase Dashboard
2. Go to **SQL Editor**
3. Copy and paste the contents of `delete-all-pilgrims-complete.sql`
4. **IMPORTANT:** Uncomment and set the safety check to `TRUE`:
   ```sql
   IF TRUE THEN  -- Change from FALSE to TRUE
   ```
5. Click **Run**

### Step 3: Delete Auth Users (Optional)

If you want to also delete the auth users from `auth.users`:

#### Option A: Via Supabase Dashboard

1. Go to **Authentication** → **Users**
2. Manually delete each pilgrim user

#### Option B: Via Script (Recommended)

1. Install dependencies:
   ```bash
   npm install @supabase/supabase-js
   ```
2. Set environment variables:
   ```bash
   export NEXT_PUBLIC_SUPABASE_URL="your_supabase_url"
   export SUPABASE_SERVICE_ROLE_KEY="your_service_role_key"
   ```
3. Run the script:
   ```bash
   node delete-pilgrims-auth-users.js
   ```

## 🔍 Verification

After running the scripts, verify the deletion:

```sql
-- Check remaining pilgrims
SELECT COUNT(*) FROM public.pilgrims;

-- Check remaining pilgrim users
SELECT COUNT(*) FROM public.users WHERE role = 'pilgrim';

-- Check remaining pilgrim documents
SELECT COUNT(*) FROM public.pilgrim_documents;

-- Check remaining group assignments
SELECT COUNT(*) FROM public.group_pilgrims;

-- Check remaining trip assignments
SELECT COUNT(*) FROM public.trip_pilgrims;
```

All counts should be 0.

## 🛡️ Safety Features

The SQL script includes:

- **Safety check** that must be manually enabled
- **Verification queries** to confirm deletion
- **Detailed logging** of what was deleted
- **Foreign key constraint handling** (deletes related data first)

## 🔧 Troubleshooting

### If you get foreign key constraint errors:

- Make sure you're running the script in the correct order
- Check if there are any custom foreign key constraints

### If auth user deletion fails:

- Verify you have the correct service role key
- Check Supabase project permissions
- Try deleting auth users manually via the dashboard

### If some pilgrims remain:

- Check for any custom constraints or triggers
- Verify the safety check was set to `TRUE`
- Run the verification queries to identify remaining data

## 📞 Support

If you encounter issues:

1. Check the Supabase logs
2. Verify your database permissions
3. Ensure all environment variables are set correctly
4. Contact your database administrator if needed

## 🔄 Recovery

If you need to recover data:

1. Restore from your backup:
   ```bash
   psql your_database < backup_before_pilgrim_deletion.sql
   ```
2. Or restore from Supabase's automatic backups (if available)

---

**Remember: Always test on a development environment first!**
