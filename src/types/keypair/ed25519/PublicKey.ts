import * as ed25519 from '@noble/ed25519';
import { Conversions } from '../../Conversions';
import { readPemBody } from '../utils';

/** Expected size of an Ed25519 public key in bytes. */
const PublicKeySize = 32;
const ED25519_PEM_PUBLIC_KEY_TAG = 'PUBLIC KEY';
const SPKI_PREFIX = Uint8Array.from([
  48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0
]);

/**
 * Represents an Ed25519 public key, supporting signature verification
 * and loading from byte arrays.
 */
export class PublicKey {
  /** The raw bytes of the public key. */
  private key: Uint8Array;

  /**
   * Creates an instance of PublicKey.
   * @param key - The public key bytes.
   */
  constructor(key: Uint8Array) {
    this.key = key;
  }

  /**
   * Retrieves the byte array of the public key.
   * @returns A `Uint8Array` representing the public key.
   */
  bytes(): Uint8Array {
    return this.key;
  }

  /**
   * Convert this instance's public key to PEM format
   * @returns A PEM compliant string containing this instance's public key
   */
  public toPem(): string {
    const encoded = Conversions.encodeBase64(
      Buffer.concat([SPKI_PREFIX, Buffer.from(this.key)])
    );

    return (
      `-----BEGIN ${ED25519_PEM_PUBLIC_KEY_TAG}-----\n` +
      `${encoded}\n` +
      `-----END ${ED25519_PEM_PUBLIC_KEY_TAG}-----\n`
    );
  }

  /**
   * Creates a PublicKey instance from a PEM-encoded string.
   * @param content - The PEM string representing the private key.
   * @returns A new PublicKey instance.
   * @throws Error if the content cannot be properly parsed.
   */
  static fromPem(content: string): PublicKey {
    const der = readPemBody(content, ED25519_PEM_PUBLIC_KEY_TAG);

    switch (der.length) {
      case 44:
        if (Buffer.from(der.subarray(0, 12)).equals(SPKI_PREFIX)) {
          return PublicKey.fromBytes(der.subarray(12));
        }
        break;
      case 32:
        return PublicKey.fromBytes(der);
      case 64:
        if (
          Buffer.from(ed25519.sync.getPublicKey(der.subarray(0, 32))).equals(
            der.subarray(32)
          )
        ) {
          return PublicKey.fromBytes(der.subarray(32));
        }
        break;
      default:
        break;
    }
    throw new Error('Not an Ed25519 public key');
  }

  /**
   * Verifies a signature for a given message.
   * Utilizes the Ed25519 algorithm to check if the signature is valid
   * for the given message and public key.
   * @param message - The original message that was signed.
   * @param signature - The signature to verify.
   * @returns `true` if the signature is valid, or `false` otherwise.
   */
  verifySignature(message: Uint8Array, signature: Uint8Array): boolean {
    if (signature.length !== 64) return false;
    return ed25519.sync.verify(signature, message, this.key);
  }

  /**
   * Creates a PublicKey instance from a byte array.
   * Validates the length and curve membership, and copies the input.
   * @param data - The byte array representing the public key.
   * @returns A new PublicKey instance.
   * @throws Error if the length is not `PublicKeySize` or the bytes are not a curve point.
   */
  static fromBytes(data: Uint8Array): PublicKey {
    if (data.length !== PublicKeySize) {
      throw new Error(
        `Invalid public key length: expected ${PublicKeySize} bytes, got ${data.length}`
      );
    }
    try {
      ed25519.Point.fromHex(data);
    } catch (error) {
      throw new Error('Invalid Ed25519 public key', { cause: error });
    }
    return new PublicKey(Uint8Array.from(data));
  }
}
