import { NextResponse } from 'next/server';

import { tripService } from '@/lib/database';
import { getSupabaseAdmin } from '@/lib/supabase';
const supabaseAdmin = getSupabaseAdmin();

import type { NextRequest} from 'next/server';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  try {
    const { tripId, activityId } = await params;

    // Check if trip is archived
    const isArchived = await tripService.isArchived(tripId);
    if (isArchived) {
      return NextResponse.json(
        {
          error: 'Cannot update activity: trip is archived',
        },
        { status: 403 },
      );
    }

    const updatedActivity = await request.json();

    // Validate required fields
    if (!updatedActivity.tijd || !updatedActivity.naam || !updatedActivity.datum) {
      return NextResponse.json({ error: 'Tijd, naam en datum zijn verplicht' }, { status: 400 });
    }

    // Fetch existing activity to preserve is_manual if not explicitly provided
    const { data: existingActivity } = await supabaseAdmin
      .from('activiteiten')
      .select('is_manual')
      .eq('id', activityId)
      .eq('reis_id', tripId)
      .single();

    // Update the activity with all fields including new ones
    const updateData: any = {
      datum: updatedActivity.datum,
      tijd: updatedActivity.tijd,
      naam: updatedActivity.naam,
      omschrijving: updatedActivity.omschrijving,
      opmerkingen: updatedActivity.opmerkingen,
      // New fields for Acties/Adhoc functionality
      activity_type: updatedActivity.activity_type || null,
      deadline_tijd: updatedActivity.deadline_tijd || null,
      verzend_notificatie: updatedActivity.verzend_notificatie ?? false,
      toon_in_schema: updatedActivity.toon_in_schema ?? true,
      type_reactie: updatedActivity.type_reactie || null,
      doelgroep: updatedActivity.doelgroep || null,
      // Behoud bestaande is_manual waarde als deze niet expliciet wordt meegegeven
      is_manual:
        updatedActivity.is_manual !== undefined
          ? updatedActivity.is_manual
          : (existingActivity?.is_manual ?? true),
    };

    console.log('TripSchedule API - Updating in DB:', updateData);

    const { data, error } = await supabaseAdmin
      .from('activiteiten')
      .update(updateData)
      .eq('id', activityId)
      .eq('reis_id', tripId)
      .select()
      .single();

    if (error) {
      console.error('Error updating activity:', error);
      return NextResponse.json({ error: 'Failed to update activity' }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      activity: data,
      message: 'Activiteit succesvol bijgewerkt',
    });
  } catch (error) {
    console.error('Error in activity update:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> },
) {
  try {
    const { tripId, activityId } = await params;

    // Check if trip is archived
    const isArchived = await tripService.isArchived(tripId);
    if (isArchived) {
      return NextResponse.json(
        {
          error: 'Cannot delete activity: trip is archived',
        },
        { status: 403 },
      );
    }

    // Delete the activity
    const { error } = await supabaseAdmin
      .from('activiteiten')
      .delete()
      .eq('id', activityId)
      .eq('reis_id', tripId);

    if (error) {
      console.error('Error deleting activity:', error);
      return NextResponse.json({ error: 'Failed to delete activity' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'Activiteit succesvol verwijderd',
    });
  } catch (error) {
    console.error('Error in activity deletion:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
