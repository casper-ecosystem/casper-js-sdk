import { Conversions } from '../Conversions';

export const ED25519_PKCS8_PREFIX = Uint8Array.from([
  48, 46, 2, 1, 0, 48, 5, 6, 3, 43, 101, 112, 4, 34, 4, 32
]);
export const ED25519_SPKI_PREFIX = Uint8Array.from([
  48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0
]);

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
