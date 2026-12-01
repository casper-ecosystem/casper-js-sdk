import * as secp256k1 from '@noble/secp256k1';
import { sha256 } from '@noble/hashes/sha2';
import { Conversions } from '../../Conversions';
import { readPemBody } from '../utils';
import { encodePublic } from './encoders';

/** The expected size of a secp256k1 public key in bytes. */
const PublicKeySize = 33;

/**
 * Represents a secp256k1 public key, providing methods to retrieve the compressed
 * public key bytes and verify digital signatures.
 */
export class PublicKey {
  /** The raw bytes of the public key in compressed format. */
  private key: Uint8Array;

  /**
   * Creates an instance of PublicKey.
   * @param key - The public key bytes in compressed format.
   */
  constructor(key: Uint8Array) {
    this.key = key;
  }

  /**
   * Retrieves the byte array of the public key in compressed format.
   * @returns A compressed `Uint8Array` representation of the public key.
   */
  bytes(): Uint8Array {
    return this.key;
  }

  /**
   * Convert this instance's public key to PEM format
   * @returns A PEM compliant string containing this instance's public key
   */
  public toPem(): string {
    return encodePublic(Conversions.encodeBase16(this.key), 'raw', 'pem');
  }

  /**
   * Verifies a signature for a given message.
   * Uses the secp256k1 algorithm to validate if the provided signature matches
   * the public key for the given message.
   * @param message - The original message that was signed.
   * @param signature - The signature to verify. Supports both raw (64-byte R || S) and DER formats.
   * @returns `true` if the signature is valid, or `false` otherwise.
   */
  verifySignature(message: Uint8Array, signature: Uint8Array): boolean {
    let compactSignature: Uint8Array;

    if (signature.length === 64) {
      // Use raw (R || S) format
      compactSignature = signature;
    } else {
      try {
        const parsedSig = secp256k1.Signature.fromDER(signature);
        compactSignature = parsedSig.toCompactRawBytes();
      } catch (error) {
        console.error('Failed to parse DER signature:', error);
        return false;
      }
    }

    const hash = sha256(message);

    return secp256k1.verify(compactSignature, hash, this.key);
  }

  /**
   * Creates a PublicKey instance from a PEM-encoded string.
   * @param content - The PEM string representing the private key.
   * @returns A new PublicKey instance.
   * @throws Error if the content cannot be properly parsed.
   */
  static fromPem(content: string): PublicKey {
    const der = readPemBody(content, 'PUBLIC KEY');
    const rawHex = encodePublic(Buffer.from(der), 'der', 'raw');

    let compressed: Uint8Array;
    try {
      compressed = secp256k1.Point.fromHex(rawHex).toRawBytes(true);
    } catch (error) {
      throw new Error('Invalid secp256k1 public key', { cause: error });
    }
    return PublicKey.fromBytes(compressed);
  }

  /**
   * Creates a PublicKey instance from a byte array, validating the size and curve membership.
   * @param data - The byte array representing the public key in compressed format.
   * @returns A new PublicKey instance holding a copy of the key.
   * @throws Error if the public key size is incorrect or if the key is invalid.
   */
  static fromBytes(data: Uint8Array): PublicKey {
    if (data.length !== PublicKeySize) {
      throw new Error(
        `Invalid public key length: expected ${PublicKeySize} bytes, got ${data.length}`
      );
    }

    let key: Uint8Array;
    try {
      key = secp256k1.Point.fromHex(data).toRawBytes(true);
    } catch (error) {
      throw new Error('Invalid secp256k1 public key', { cause: error });
    }

    return new PublicKey(key);
  }
}
