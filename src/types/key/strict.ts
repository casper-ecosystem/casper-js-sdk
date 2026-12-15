const HEX = /^[0-9a-fA-F]*$/;

/** Decodes `hex` only if it is exactly `byteLength` bytes of hex; `what` prefixes the error. */
export function decodeHexExact(
  hex: string,
  byteLength: number,
  what: string
): Uint8Array {
  if (hex.length !== byteLength * 2 || !HEX.test(hex)) {
    throw new Error(`${what}: expected ${byteLength * 2} hex characters`);
  }
  return Uint8Array.from(Buffer.from(hex, 'hex'));
}

/** Removes `prefix` only when `source` starts with it. */
export function stripPrefix(source: string, prefix: string): string {
  return source.startsWith(prefix) ? source.slice(prefix.length) : source;
}
