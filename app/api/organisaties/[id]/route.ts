import { NextResponse } from 'next/server';

import { getSupabaseAdmin } from '@/lib/database';

import type { NextRequest} from 'next/server';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organisatie ID is required' }, { status: 400 });
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: organisatie, error } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Error fetching organisatie:', error);
      return NextResponse.json(
        { error: 'Failed to fetch organisatie', details: error.message },
        { status: 500 },
      );
    }

    if (!organisatie) {
      return NextResponse.json({ error: 'Organisatie not found' }, { status: 404 });
    }

    return NextResponse.json(organisatie);
  } catch (error) {
    console.error('Exception in GET /api/organisaties/[id]:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
