import { equalBytes } from '@noble/curves/utils';
import { Conversions } from '../Conversions';

export const ED25519_PKCS8_PREFIX = Uint8Array.from([
  48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 112, 4, 34, 4, 32
]);
export const ED25519_SPKI_PREFIX = Uint8Array.from([
  48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0
]);
/** PKCS#8 and SPKI with explicit NULL algorithm parameters, which RFC 8410 forbids but older tools wrote. */
export const ED25519_PKCS8_NULL_PARAMS_PREFIX = Uint8Array.from([
  48, 48, 2, 1, 0, 48, 7, 6, 3, 43, 101, 112, 5, 0, 4, 34, 4, 32
]);
export const ED25519_SPKI_NULL_PARAMS_PREFIX = Uint8Array.from([
  48, 44, 48, 7, 6, 3, 43, 101, 112, 5, 0, 3, 33, 0
]);
/** The bare `CurvePrivateKey` OCTET STRING inside a PKCS#8 body. */
export const ED25519_CURVE_PRIVATE_KEY_PREFIX = Uint8Array.from([4, 32]);

/**
 * True for a 32-byte body that is a truncated PKCS#8 or SPKI file rather than a raw key.
 * The 2-byte `CurvePrivateKey` prefix is left out: real raw seeds start with it.
 */
export function startsWithDerPrefix(body: Uint8Array): boolean {
  return [
    ED25519_PKCS8_PREFIX,
    ED25519_SPKI_PREFIX,
    ED25519_PKCS8_NULL_PARAMS_PREFIX,
    ED25519_SPKI_NULL_PARAMS_PREFIX
  ].some(prefix => equalBytes(body.subarray(0, prefix.length), prefix));
}

/**
 * Body of the PEM block labelled `label` if there is one; otherwise every non-`---` line,
 * joined and base64-decoded, which is how headerless legacy key files are read.
 */
export function readPemBody(content: string, label: string): Uint8Array {
  const lines = content.split(/\r?\n/).map(line => line.trim());
  const start = lines.indexOf(`-----BEGIN ${label}-----`);
  const stop =
    start === -1 ? -1 : lines.indexOf(`-----END ${label}-----`, start + 1);
  const bodyLines =
    stop === -1
      ? lines.filter(line => !line.startsWith('---'))
      : lines.slice(start + 1, stop);
  return Conversions.decodeBase64(bodyLines.join(''));
}
