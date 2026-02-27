import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function GET(request: NextRequest) {
  try {
    console.log('Test documents API called');

    // Test database connection
    const { data: testData, error: testError } = await supabaseAdmin
      .from('guide_documents')
      .select('count')
      .limit(1);

    console.log('Database connection test:', { testData, testError });

    // Get all documents
    const { data: allDocuments, error: allDocsError } = await supabaseAdmin
      .from('guide_documents')
      .select('id, guide_id, document_name, upload_date')
      .limit(10);

    console.log('All documents query:', { allDocuments, allDocsError });

    return NextResponse.json({
      success: true,
      testData,
      testError,
      allDocuments,
      allDocsError,
      documentCount: allDocuments?.length || 0,
    });
  } catch (error) {
    console.error('Test API error:', error);
    return NextResponse.json(
      {
        error: 'Test API failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
