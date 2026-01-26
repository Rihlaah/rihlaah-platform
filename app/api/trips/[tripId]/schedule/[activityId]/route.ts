import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdminClient'
import { tripService } from '@/lib/database'

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> }
) {
  try {
    const { tripId, activityId } = await params
    
    // Check if trip is archived
    const isArchived = await tripService.isArchived(tripId)
    if (isArchived) {
      return NextResponse.json({ 
        error: 'Cannot update activity: trip is archived' 
      }, { status: 403 })
    }
    
    const updatedActivity = await request.json()

    // Validate required fields
    if (!updatedActivity.tijd || !updatedActivity.naam || !updatedActivity.datum) {
      return NextResponse.json({ error: 'Tijd, naam en datum zijn verplicht' }, { status: 400 })
    }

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
      is_manual: updatedActivity.is_manual ?? false
    }

    console.log('TripSchedule API - Updating in DB:', updateData)

    const { data, error } = await supabaseAdmin
      .from('activiteiten')
      .update(updateData)
      .eq('id', activityId)
      .eq('reis_id', tripId)
      .select()
      .single()

    if (error) {
      console.error('Error updating activity:', error)
      return NextResponse.json({ error: 'Failed to update activity' }, { status: 500 })
    }

    if (!data) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 })
    }

    return NextResponse.json({ 
      success: true, 
      activity: data,
      message: 'Activiteit succesvol bijgewerkt'
    })

  } catch (error) {
    console.error('Error in activity update:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string; activityId: string }> }
) {
  try {
    const { tripId, activityId } = await params

    // Check if trip is archived
    const isArchived = await tripService.isArchived(tripId)
    if (isArchived) {
      return NextResponse.json({ 
        error: 'Cannot delete activity: trip is archived' 
      }, { status: 403 })
    }

    // Delete the activity
    const { error } = await supabaseAdmin
      .from('activiteiten')
      .delete()
      .eq('id', activityId)
      .eq('reis_id', tripId)

    if (error) {
      console.error('Error deleting activity:', error)
      return NextResponse.json({ error: 'Failed to delete activity' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true,
      message: 'Activiteit succesvol verwijderd'
    })

  } catch (error) {
    console.error('Error in activity deletion:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
