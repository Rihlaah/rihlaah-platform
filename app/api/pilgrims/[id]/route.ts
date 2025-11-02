import { NextRequest, NextResponse } from 'next/server'
import { pilgrimService } from '@/lib/database'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    
    // Remove email from body if present - email cannot be changed for pilgrims
    const { email, ...updateData } = body
    
    if (email !== undefined) {
      console.warn('Email update attempted for pilgrim - ignoring email field')
    }
    
    // Update pilgrims table (email field is excluded)
    const updatedPilgrim = await pilgrimService.update(id, updateData)
    
    return NextResponse.json({ pilgrim: updatedPilgrim })
  } catch (error) {
    console.error('Error updating pilgrim:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}

