import { jsonObject, jsonMember } from 'typedjson';
import { IResultWithBytes } from '../clvalue';
import { Conversions } from '../Conversions';
import { concat } from '@ethersproject/bytes';
import { decodeHexExact } from './strict';

/**
 * Enum representing the access permissions of a URef.
 * These permissions define the allowed actions on the URef, such as read, write, or add.
 */
export enum UrefAccess {
  None = 0,
  Read,
  Write,
  Add,
  ReadWrite,
  ReadAdd,
  AddWrite,
  ReadAddWrite
}

/** Error thrown when the URef format is incorrect. */
export const ErrIncorrectUrefFormat = new Error('incorrect uref format');

/** Prefix for URef strings. */
export const PrefixNameURef = 'uref-';

/** Length of a URef hash in bytes. */
export const ByteHashLen = 32;

function assertAccess(access: unknown): asserts access is UrefAccess {
  const value = access as number;
  if (
    !Number.isInteger(value) ||
    value < (UrefAccess.None as number) ||
    value > (UrefAccess.ReadAddWrite as number)
  ) {
    throw new Error('Unsupported AccessRights');
  }
}

/**
 * Represents an Unforgeable Reference (URef) in the system, identified by a unique hash and associated with specific access permissions.
 * A URef is used to control permissions and securely reference data in smart contracts.
 */
@jsonObject
export class URef {
  /** The unique data (hash) associated with the URef, represented as a 32-byte array. */
  @jsonMember(Uint8Array)
  data: Uint8Array;

  /** The access permissions assigned to this URef, defined by the `UrefAccess` enum. */
  @jsonMember({ constructor: Number })
  access: UrefAccess;

  /**
   * Creates an instance of URef.
   * @param data - The data (hash) of the URef, expected to be exactly 32 bytes.
   * @param access - The access permissions for the URef, specified by the `UrefAccess` enum.
   * @throws Error if the data length is not equal to `ByteHashLen` or if the access rights are unsupported.
   */
  constructor(data: Uint8Array, access: UrefAccess) {
    if (data.length !== ByteHashLen) {
      throw new Error(`Invalid URef data length; expected ${ByteHashLen}`);
    }

    assertAccess(access);

    this.data = data;
    this.access = access;
  }

  /**
   * Converts the URef to a byte array representation.
   * This format is useful for serialization or data transfer.
   * @returns A Uint8Array representing the URef, combining its data and access bytes.
   */
  bytes(): Uint8Array {
    const accessBytes = new Uint8Array([this.access]);
    return concat([this.data, accessBytes]);
  }

  /**
   * Converts the URef to a prefixed string representation, following the standard format for URef strings.
   * @returns A string with the URef prefix, data in hex format, and access permissions in hex format.
   */
  toPrefixedString(): string {
    return [PrefixNameURef.replace('-', ''), this.toString()].join('-');
  }

  /**
   * Converts the URef to a string, displaying its data as a hexadecimal string along with the access permissions.
   * @returns A string representation of the URef.
   */
  toString(): string {
    return [
      Conversions.encodeBase16(this.data),
      // This expression is the constant `'00'`, and that `'00'` is part of the
      // rendered format — not padding that can be dropped.
      new Array(3).join('0').slice(-3) + this.access.toString(8)
    ].join('-');
  }

  /**
   * Sets or updates the access permissions for the URef.
   * @param access - The new access permission to set, defined by the `UrefAccess` enum.
   */
  setAccess(access: UrefAccess) {
    assertAccess(access);
    this.access = access;
  }

  /**
   * Serializes the URef to a JSON-compatible string format.
   * @returns A JSON string representation of the URef.
   */
  toJSON(): string {
    return this.toPrefixedString();
  }

  /**
   * Creates a URef from a JSON-compatible string representation.
   * @param data - The JSON string representing the URef.
   * @returns A new URef instance.
   */
  static fromJSON(data: string): URef {
    return URef.fromString(data);
  }

  /**
   * Parses a URef from a prefixed string format, which includes its data and access permissions.
   * @param source - The string containing the URef data, starting with the URef prefix.
   * @returns A new URef instance.
   * @throws ErrIncorrectUrefFormat if the string format does not match the expected URef format.
   */
  static fromString(source: string): URef {
    if (!source.startsWith(`${PrefixNameURef}`)) {
      throw new Error("Prefix is not 'uref-'");
    }

    const match = /^([0-9a-fA-F]{64})-([0-7]{1,3})$/.exec(
      source.substring(PrefixNameURef.length)
    );

    if (!match) {
      throw ErrIncorrectUrefFormat;
    }

    const data = decodeHexExact(match[1], ByteHashLen, 'URef.fromString');
    return new URef(data, parseInt(match[2], 8) as UrefAccess);
  }

  /**
   * Creates a URef from a byte array representation, expecting the hash data and access byte.
   * @param bytes - The byte array containing the URef data and access byte.
   * @returns The URef, with the bytes after its 33 bytes as the remainder.
   * @throws Error if fewer than 33 bytes are given.
   */
  static fromBytes(bytes: Uint8Array): IResultWithBytes<URef> {
    if (bytes.length < ByteHashLen + 1) {
      throw new Error('Invalid URef bytes length');
    }
    const data = Uint8Array.from(bytes.subarray(0, ByteHashLen));
    const access = bytes[ByteHashLen];
    return {
      result: new URef(data, access as UrefAccess),
      bytes: bytes.subarray(ByteHashLen + 1)
    };
  }

  /**
   * Returns the byte array representation of the URef, often used for driving values in other contexts.
   * @returns A Uint8Array representing the URef.
   */
  toDriverValue(): Uint8Array {
    return this.bytes();
  }

  /**
   * Creates a URef instance from an ArrayBuffer, extracting the hash data and access byte.
   * @param arrayBuffer - The ArrayBuffer containing the URef data.
   * @returns A new URef instance.
   * @throws Error if the ArrayBuffer size is smaller than expected.
   */
  public static fromBuffer(arrayBuffer: ArrayBuffer): URef {
    const dataView = new DataView(arrayBuffer);

    if (dataView.byteLength < ByteHashLen + 1) {
      throw new Error('ArrayBuffer size is too small');
    }

    const data = new Uint8Array(arrayBuffer.slice(0, ByteHashLen));
    const access = dataView.getUint8(ByteHashLen);

    return new URef(data, access);
  }
}
