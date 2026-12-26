// Card #819: the platform may be deployed before the backend. A function that does not exist yet
// means "as before"; every other error stays an error.

// PostgREST does not know the function, or the database does not.
const NOT_IN_SCHEMA_CACHE = 'PGRST202';
const UNDEFINED_FUNCTION = '42883';

const reported = new Set<string>();

function saysMissing(error: { code?: string; message?: string }, functionName: string): boolean {
  if (error.code === NOT_IN_SCHEMA_CACHE) {
    return true;
  }
  // 42883 can also come from inside a function that does exist.
  return error.code === UNDEFINED_FUNCTION && Boolean(error.message?.includes(functionName));
}

/** True when the RPC failed only because the backend is older. Warns once per cold start. */
export function isFunctionMissing(
  error: { code?: string; message?: string } | null,
  functionName: string,
): boolean {
  if (!error || !saysMissing(error, functionName)) {
    return false;
  }
  if (!reported.has(functionName)) {
    reported.add(functionName);
    console.warn('backend_function_missing', { function: functionName });
  }
  return true;
}
