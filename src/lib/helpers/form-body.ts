import { NextResponse } from 'next/server';

const HTTP_BAD_REQUEST = 400;

/** The form of a multipart or urlencoded request, or null when the body is no form. */
export async function readFormData(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

/** A body that is no form is the caller's mistake: 400 with the route's own sentence, never a 500. */
export function notAFormResponse(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: HTTP_BAD_REQUEST });
}
