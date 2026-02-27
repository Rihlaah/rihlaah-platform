# Scripts Directory

This directory contains utility scripts for managing the Rihlaah MVP application.

## Available Scripts

### delete-trip-schedule.js

Deletes all activities (reisschema) for a specific trip, allowing you to regenerate the schedule with updated data.

**Usage:**

```bash
node scripts/delete-trip-schedule.js <tripId>
```

**Examples:**

```bash
# Delete schedule for a specific trip
node scripts/delete-trip-schedule.js 5f4790a3-1882-424c-8e15-a00527aa2c27

# Or make it executable and run directly
chmod +x scripts/delete-trip-schedule.js
./scripts/delete-trip-schedule.js 5f4790a3-1882-424c-8e15-a00527aa2c27
```

**Features:**

- ✅ Validates trip ID format (UUID)
- ✅ Checks if trip exists before deletion
- ✅ Shows existing activities before deletion
- ✅ Provides clear success/error messages
- ✅ Uses service role key to bypass RLS
- ✅ Safe deletion with confirmation of what's being deleted

**Use Cases:**

- 🧪 Testing schedule generation with different data
- 🔄 Resetting a trip's schedule after data updates
- 🐛 Debugging schedule-related issues
- 🧹 Cleaning up test data

**Requirements:**

- Node.js environment
- Valid `.env` file with Supabase credentials:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`

**Setup:**

1. Create a `.env` file in the project root
2. Add your Supabase credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
   ```
3. Find these values in your Supabase project:
   - **Project URL**: Settings > API > Project URL
   - **Service Role Key**: Settings > API > service_role key (secret)

**Finding Trip IDs:**
Trip IDs can be found in the URL when viewing a trip in the dashboard:

```
/dashboard/organisator/reizen/[tripId]
```

## Environment Setup

Make sure your `.env` file contains the required Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

## Safety Notes

- ⚠️ This script permanently deletes activities from the database
- 🔒 Uses service role key to bypass Row Level Security
- 🎯 Only deletes activities for the specified trip ID
- 📋 Always shows what will be deleted before proceeding
