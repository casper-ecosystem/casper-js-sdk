import { IResultWithBytes } from './CLValue';
import { CLValueUInt32 } from './Numeric';
import { fromBytesString, toBytesString } from '../ByteConverters';

/**
 * Represents a string value in the Casper type system.
 */
export class CLValueString {
  private value: string;

  /**
   * Initializes a new instance of the CLValueString class.
   * @param value - The string value to be represented.
   */
  constructor(value: string) {
    this.value = value;
  }

  /**
   * Converts the string value to its byte representation.
   * The result is a Uint8Array containing the UTF-8 byte length of the string (as a 4-byte little-endian prefix) followed by the UTF-8 bytes.
   * @returns A Uint8Array representing the bytes of the string.
   */
  public bytes(): Uint8Array {
    return toBytesString(this.value);
  }

  /**
   * Converts the instance to a JSON-compatible string.
   *
   * @returns {string} The string representation of the instance.
   */
  public toJSON(): string {
    return this.toString();
  }

  /**
   * Provides the string value.
   * @returns The string value.
   */
  public toString(): string {
    return this.value;
  }

  /**
   * Creates a CLValueString instance from a Uint8Array.
   * Parses the byte array to retrieve the string value, interpreting the first 4 bytes as the string length.
   * @param source - The Uint8Array containing the byte representation of the string value.
   * @returns An object containing the new CLValueString instance and any remaining bytes.
   */
  public static fromBytes(source: Uint8Array): IResultWithBytes<CLValueString> {
    const { result: u32, bytes: rest } = CLValueUInt32.fromBytes(source);
    const size = u32.toNumber();
    if (size > rest.length) {
      throw new Error(
        `CLValueString.fromBytes: string length ${size} exceeds input`
      );
    }

    return {
      result: new CLValueString(fromBytesString(rest.subarray(0, size))),
      bytes: rest.subarray(size)
    };
  }
}
