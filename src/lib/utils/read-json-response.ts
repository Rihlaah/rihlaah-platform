/**
 * Defensive JSON reading for client fetches. A captive portal, a proxy or a
 * gateway can answer an API call with HTTP 200 and an HTML page; `response.json()`
 * then throws an English SyntaxError that must never reach the user.
 */

/** The parsed JSON body, or null when the body is not JSON (an HTML page, empty). Never throws. */
export async function readJsonBody(response: Response): Promise<unknown> {
  try {
    return JSON.parse(await response.text());
  } catch {
    return null;
  }
}

/** The parsed JSON object body; throws an Error carrying `message` when it is not JSON. */
export async function requireJsonBody<T = Record<string, unknown>>(
  response: Response,
  message: string,
): Promise<T> {
  const body = await readJsonBody(response);
  if (body === null || typeof body !== 'object') {
    throw new Error(message);
  }
  return body as T;
}
