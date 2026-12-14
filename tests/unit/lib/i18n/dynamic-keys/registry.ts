// Card #703: what a dynamic translator call can ask for, written down once per call.

/** A call that builds or looks up its key at run time, and every key it can ask for. */
export interface Lookup {
  /** `<file>::<callee>(<first argument as written>)`, as dynamic-keys.test.ts prints it. */
  id: string;
  /** The translator namespaces this call can run under; `null` means the one declared in the file. */
  namespaces: string[] | null;
  /** Every key the call can ask for, relative to the namespace. */
  keys: string[];
}

/** A call that is not a catalog lookup of its own, with the reason. */
export interface Exemption {
  id: string;
  reason: string;
}

export function lookup(
  file: string,
  call: string,
  keys: string[],
  namespaces?: string | string[],
): Lookup {
  const spaces = namespaces === undefined ? null : [namespaces].flat();
  return { id: `${file}::${call}`, namespaces: spaces, keys };
}

export function exempt(file: string, call: string, reason: string): Exemption {
  return { id: `${file}::${call}`, reason };
}

/** `translate('prefix.' + each)` for a list of ends. */
export function under(prefix: string, ends: string[], suffix = ''): string[] {
  return ends.map((end) => `${prefix}${end}${suffix}`);
}
