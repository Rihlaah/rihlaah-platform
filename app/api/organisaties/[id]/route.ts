import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/database';
import { apiError, API_ERRORS } from '@/lib/api-error';

import { getSupabaseAdmin } from '@/lib/database';

import type { NextRequest } from 'next/server';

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
      return apiError('Failed to fetch organisatie', 500, error, 'organisaties/[id]');
    }

    if (!organisatie) {
      return NextResponse.json({ error: 'Organisatie not found' }, { status: 404 });
    }

    return NextResponse.json(organisatie);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'organisaties/[id]');
  }
}
