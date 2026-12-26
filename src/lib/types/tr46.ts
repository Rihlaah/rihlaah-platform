// tr46 ships no types. Only what the app calls.
declare module 'tr46' {
  interface ToAsciiOptions {
    checkBidi?: boolean;
    checkJoiners?: boolean;
  }

  /** Null: not a valid domain name (UTS46). */
  export function toASCII(domainName: string, options?: ToAsciiOptions): string | null;
}
