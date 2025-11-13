// Execute SQL script via Supabase Admin API
const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

// Load environment variables
require('dotenv').config()

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Error: Missing environment variables')
  console.error('Required: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

async function executeSQLScript(scriptPath) {
  try {
    console.log(`Reading SQL script: ${scriptPath}`)
    const sqlScript = fs.readFileSync(scriptPath, 'utf8')
    
    // Split script into individual statements (semicolon-separated)
    // Remove comments and empty lines
    const statements = sqlScript
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'))
      .filter(s => !s.match(/^\s*$/) && !s.match(/^\/\*/))
    
    console.log(`Found ${statements.length} SQL statements to execute`)
    
    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i]
      
      // Skip SELECT statements for verification (they don't need to be executed)
      if (statement.trim().toUpperCase().startsWith('SELECT')) {
        console.log(`\n[${i + 1}/${statements.length}] Skipping SELECT statement (verification query)`)
        continue
      }
      
      console.log(`\n[${i + 1}/${statements.length}] Executing statement...`)
      console.log(`Statement preview: ${statement.substring(0, 100)}...`)
      
      try {
        const { data, error } = await supabase.rpc('exec_sql', { sql_query: statement })
        
        if (error) {
          // Try direct query execution if RPC doesn't work
          console.log('RPC method failed, trying direct query...')
          const { data: queryData, error: queryError } = await supabase
            .from('_exec_sql')
            .select('*')
            .limit(0)
          
          // If that also fails, we need to use a different approach
          // Use the REST API directly
          const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': supabaseServiceKey,
              'Authorization': `Bearer ${supabaseServiceKey}`
            },
            body: JSON.stringify({ sql_query: statement })
          })
          
          if (!response.ok) {
            // Last resort: use Supabase's query endpoint
            console.log('Trying alternative method: direct SQL execution via REST API')
            const altResponse = await fetch(`${supabaseUrl}/rest/v1/`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'apikey': supabaseServiceKey,
                'Authorization': `Bearer ${supabaseServiceKey}`,
                'Prefer': 'return=representation'
              },
              body: JSON.stringify({ query: statement })
            })
            
            if (!altResponse.ok) {
              const errorText = await altResponse.text()
              console.error(`Error executing statement ${i + 1}:`, errorText)
              throw new Error(`Failed to execute SQL: ${errorText}`)
            }
          }
        } else {
          console.log(`✓ Statement ${i + 1} executed successfully`)
        }
      } catch (err) {
        console.error(`✗ Error executing statement ${i + 1}:`, err.message)
        // Continue with next statement
      }
    }
    
    console.log('\n✓ SQL script execution completed!')
    console.log('\nNote: Please verify the changes in Supabase SQL Editor by running the verification query at the end of the script.')
    
  } catch (error) {
    console.error('Error executing SQL script:', error)
    process.exit(1)
  }
}

// Get script path from command line argument
const scriptPath = process.argv[2] || 'fix-sync-trigger-multi-org.sql'

if (!fs.existsSync(scriptPath)) {
  console.error(`Error: Script file not found: ${scriptPath}`)
  process.exit(1)
}

executeSQLScript(scriptPath)

