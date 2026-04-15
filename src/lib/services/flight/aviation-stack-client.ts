const AVIATION_STACK_API_KEY = process.env.AVIATION_STACK_API_KEY || '';
const AVIATION_STACK_BASE_URL = 'http://api.aviationstack.com/v1';

export function buildApiUrl(endpoint: string, params: Record<string, string>): string {
  const searchParams = new URLSearchParams({
    access_key: AVIATION_STACK_API_KEY,
    ...params,
  });
  return `${AVIATION_STACK_BASE_URL}/${endpoint}?${searchParams.toString()}`;
}

export async function fetchAviationStack<T>(url: string): Promise<T | null> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });

  if (!response.ok) {
    console.error('AviationStack API error:', response.status, response.statusText);
    return null;
  }

  return response.json() as Promise<T>;
}
