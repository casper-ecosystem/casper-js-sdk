import { BigNumber, BigNumberish } from '@ethersproject/bignumber';

const encodesValue = (bytes: Uint8Array, value: BigNumber): boolean => {
  const n = bytes[0];
  return (
    bytes.length === n + 1 &&
    BigNumber.from(
      n === 0 ? [0] : Uint8Array.from(bytes.subarray(1)).reverse()
    ).eq(value)
  );
};

/**
 * Abstract class representing a numeric value in the Casper type system.
 * Provides common methods and properties for numeric types.
 */
export abstract class CLValueNumeric {
  protected value: BigNumber;
  protected originalBytes?: Uint8Array;

  /**
   * The constructor is protected to ensure this class cannot be instantiated directly.
   * Subclasses can call this constructor using `super`.
   * `originalBytes` is kept, as a copy, only when it is a length-prefixed encoding of `value`;
   * otherwise `bytes()` encodes `value`, so the bytes written always carry the value shown.
   */
  protected constructor(value: BigNumberish, originalBytes?: Uint8Array) {
    this.value = BigNumber.from(value);
    if (
      originalBytes !== undefined &&
      encodesValue(originalBytes, this.value)
    ) {
      // `Uint8Array.from`, not `slice`: a Buffer's `slice` is a view of the caller's bytes.
      this.originalBytes = Uint8Array.from(originalBytes);
    }
  }

  /**
   * Converts the numeric value to its byte representation.
   * Must be implemented by subclasses.
   */
  public abstract bytes(): Uint8Array;

  /**
   * Provides a string representation of the numeric value.
   * @returns The string representation of the value.
   */
  public toString(): string {
    return this.value.toString();
  }

  /**
   * Converts the numeric value to a JavaScript number.
   * @returns The numeric value as a JavaScript number.
   */
  public toNumber(): number {
    return this.value.toNumber();
  }

  /**
   * Converts the instance to a JSON-compatible string.
   * @returns {string} The string representation of the instance.
   */
  public toJSON(): string {
    return this.toString();
  }

  /**
   * Retrieves the numeric value.
   * @returns The numeric representation of the value.
   */
  public getValue(): BigNumber {
    return this.value;
  }
}
