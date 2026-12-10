import * as ed25519 from '@noble/ed25519';
import { PrivateKeyInternal } from '../PrivateKey';
import { sha512 } from '@noble/hashes/sha2';
import { Conversions } from '../../Conversions';
import { equalBytes } from '@noble/curves/utils';
import {
  ED25519_CURVE_PRIVATE_KEY_PREFIX,
  ED25519_PKCS8_NULL_PARAMS_PREFIX,
  ED25519_PKCS8_PREFIX,
  startsWithDerPrefix,
  readPemBody
} from '../utils';

ed25519.utils.sha512Sync = (...m) => sha512(ed25519.utils.concatBytes(...m));

const ED25519_PEM_SECRET_KEY_TAG = 'PRIVATE KEY';

const secrets = new WeakMap<PrivateKey, Uint8Array>();

/**
 * Represents an Ed25519 private key, supporting key generation, signing, and PEM encoding.
 * Provides methods for creating instances from byte arrays, hexadecimal strings, and PEM format.
 */
export class PrivateKey implements PrivateKeyInternal {
  /** Size of the PEM prefix for Ed25519 private keys. */
  static PemFramePrivateKeyPrefixSize = 16;

  private get key(): Uint8Array {
    return secrets.get(this)!;
  }

  /**
   * Creates an instance of PrivateKey.
   * @param key - The private key bytes.
   */
  constructor(key: Uint8Array) {
    secrets.set(this, Uint8Array.from(key));
  }

  /**
   * Generates a new random Ed25519 private key.
   * @returns A new PrivateKey instance.
   */
  static generate(): PrivateKey {
    const keyPair = ed25519.utils.randomPrivateKey();
    return new PrivateKey(keyPair);
  }

  /**
   * Retrieves the byte array of the associated public key.
   * @returns The public key bytes.
   */
  publicKeyBytes(): Uint8Array {
    return ed25519.sync.getPublicKey(this.key);
  }

  /** Returns a copy of the private key bytes. */
  toBytes(): Uint8Array {
    return Uint8Array.from(this.key);
  }

  /**
   * Signs a message using the private key.
   * @param message - The message to sign.
   * @returns The signature bytes.
   */
  sign(message: Uint8Array): Uint8Array {
    return ed25519.sync.sign(message, this.key);
  }

  /**
   * Creates a PrivateKey instance from a byte array.
   * Validates that the byte array matches the expected length for an Ed25519 private key.
   * @param key - The byte array representing the private key.
   * @returns A new PrivateKey instance.
   * @throws Error if the byte array length is not 32.
   */
  static fromBytes(key: Uint8Array): PrivateKey {
    if (key.length !== 32) {
      throw new Error(`Invalid key size: expected 32 bytes, got ${key.length}`);
    }
    return new PrivateKey(key);
  }

  /**
   * Creates a PrivateKey instance from a hexadecimal string.
   * Converts the hexadecimal string to bytes and validates the length.
   * @param keyHex - The hexadecimal string representing the private key.
   * @returns A new PrivateKey instance.
   * @throws Error if the string is not 64 hex characters.
   */
  static fromHex(keyHex: string): PrivateKey {
    if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
      throw new Error('Invalid private key hex: expected 64 hex characters');
    }
    return PrivateKey.fromBytes(Uint8Array.from(Buffer.from(keyHex, 'hex')));
  }

  /**
   * Exports the private key to PEM format, with a standardized prefix and suffix.
   * @returns A PEM-encoded string of the private key.
   */
  toPem(): string {
    const encoded = Conversions.encodeBase64(
      Buffer.concat([ED25519_PKCS8_PREFIX, Buffer.from(this.key)])
    );

    return (
      `-----BEGIN ${ED25519_PEM_SECRET_KEY_TAG}-----\n` +
      `${encoded}\n` +
      `-----END ${ED25519_PEM_SECRET_KEY_TAG}-----\n`
    );
  }

  /**
   * Creates a PrivateKey instance from a PEM-encoded string.
   * Parses the PEM content to extract the private key bytes.
   * @param content - The PEM string representing the private key.
   * @returns A new PrivateKey instance.
   * @throws Error if the content cannot be properly parsed.
   */
  static fromPem(content: string): PrivateKey {
    const der = readPemBody(content, ED25519_PEM_SECRET_KEY_TAG);

    switch (der.length) {
      case 48:
        if (equalBytes(der.subarray(0, 16), ED25519_PKCS8_PREFIX)) {
          return new PrivateKey(der.slice(16));
        }
        break;
      case 50:
        if (equalBytes(der.subarray(0, 18), ED25519_PKCS8_NULL_PARAMS_PREFIX)) {
          return new PrivateKey(der.slice(18));
        }
        break;
      case 34:
        if (equalBytes(der.subarray(0, 2), ED25519_CURVE_PRIVATE_KEY_PREFIX)) {
          return new PrivateKey(der.slice(2));
        }
        break;
      case 32:
        if (startsWithDerPrefix(der)) break;
        return new PrivateKey(der.slice());
      case 64: {
        const seed = der.slice(0, 32);
        if (equalBytes(ed25519.sync.getPublicKey(seed), der.subarray(32))) {
          return new PrivateKey(seed);
        }
        break;
      }
      default:
        break;
    }
    throw new Error('Not an Ed25519 private key');
  }
}
