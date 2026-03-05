// Minimal health check endpoint for smoke tests and CI.
// Phase 4 TODO: Add database connectivity check.
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ status: 'ok' }, { status: 200 });
}
