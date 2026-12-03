import { BigNumber, BigNumberish } from '@ethersproject/bignumber';

/**
 * A utility class for various data conversions used in the Casper ecosystem.
 * Provides methods to convert between different encodings (Base64, Base16) and to perform conversions between CSPR and motes.
 */
export class Conversions {
  /**
   * Encodes a `Uint8Array` into a string using Base-64 encoding.
   *
   * @param bytes - The `Uint8Array` to be encoded.
   * @returns A Base-64 encoded string representation of the input bytes.
   *
   * @example
   * const bytes = new Uint8Array([72, 101, 108, 108, 111]);
   * const base64 = Conversions.encodeBase64(bytes);
   * console.log(base64); // Outputs: "SGVsbG8="
   */
  static encodeBase64(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64');
  }

  /**
   * Decodes a Base-64 encoded string and returns a `Uint8Array` of bytes.
   *
   * @param base64String - The Base-64 encoded string to be decoded.
   * @returns A `Uint8Array` containing the decoded bytes.
   * @throws Error if the input is not canonical padded standard-alphabet Base-64.
   *
   * @example
   * const base64 = "SGVsbG8=";
   * const bytes = Conversions.decodeBase64(base64);
   * console.log(bytes); // Outputs: Uint8Array(5) [72, 101, 108, 108, 111]
   */
  static decodeBase64(base64String: string): Uint8Array {
    const bytes = Buffer.from(base64String, 'base64');
    // Re-encoding rejects every input Buffer would have decoded leniently.
    if (bytes.toString('base64') !== base64String) {
      throw new Error('Invalid base64 string');
    }
    return new Uint8Array(bytes);
  }

  /**
   * Converts a Base-64 encoded string to a Base-16 (hexadecimal) encoded string.
   *
   * @param base64 - The Base-64 encoded string to be converted.
   * @returns A Base-16 encoded string.
   *
   * @example
   * const base64 = "SGVsbG8=";
   * const base16 = Conversions.base64to16(base64);
   * console.log(base16); // Outputs: "48656c6c6f"
   */
  static base64to16(base64: string): string {
    return Conversions.encodeBase16(Conversions.decodeBase64(base64));
  }

  /**
   * Encodes a `Uint8Array` into a string using Base-16 (hexadecimal) encoding.
   *
   * @param bytes - The `Uint8Array` to be encoded.
   * @returns A Base-16 encoded string representation of the input bytes.
   *
   * @example
   * const bytes = new Uint8Array([72, 101, 108, 108, 111]);
   * const base16 = Conversions.encodeBase16(bytes);
   * console.log(base16); // Outputs: "48656c6c6f"
   */
  static encodeBase16(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('hex');
  }

  /**
   * Decodes a Base-16 (hexadecimal) encoded string and returns a `Uint8Array` of bytes.
   *
   * @param base16String - The Base-16 encoded string to be decoded.
   * @returns A `Uint8Array` containing the decoded bytes.
   * @throws Error if the input has odd length or contains a non-hex character.
   *
   * @example
   * const base16 = "48656c6c6f";
   * const bytes = Conversions.decodeBase16(base16);
   * console.log(bytes); // Outputs: Uint8Array(5) [72, 101, 108, 108, 111]
   */
  static decodeBase16(base16String: string): Uint8Array {
    if (base16String.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(base16String)) {
      throw new Error('Invalid hex string');
    }
    return new Uint8Array(Buffer.from(base16String, 'hex'));
  }

  /**
   * Converts a CSPR amount to its mote equivalent.
   *
   * @param cspr - A non-negative decimal `string` or `number` amount of CSPR.
   * @returns A `BigNumber` containing the equivalent amount in motes.
   * @throws Error if the input is not a plain non-negative decimal, or has a
   * non-zero digit beyond the 9th decimal place.
   *
   * @remarks
   * 1 CSPR = 10^9 motes
   *
   * @example
   * const cspr = 1;
   * const motes = Conversions.csprToMotes(cspr);
   * console.log(motes.toString()); // Outputs: "1000000000"
   */
  static csprToMotes(cspr: string | number): BigNumber {
    const text = typeof cspr === 'number' ? String(cspr) : cspr;

    if (typeof text !== 'string' || !/^\d+(\.\d+)?$/.test(text)) {
      throw new Error(
        'Invalid input: cspr must be a string representing a valid positive number.'
      );
    }

    const [integerPart, fraction = ''] = text.split('.');

    if (/[1-9]/.test(fraction.slice(9))) {
      throw new Error('Invalid input: cspr has more than 9 decimal places.');
    }

    return BigNumber.from(integerPart)
      .mul(10 ** 9)
      .add((fraction + '000000000').slice(0, 9));
  }

  /**
   * Converts an amount in motes to its CSPR equivalent.
   *
   * @param motes - A `BigNumberish` amount of motes to convert to CSPR.
   * @returns The exact decimal CSPR amount as a string, without trailing zeros.
   * @throws Error if `motes` is negative.
   *
   * @remarks
   * 1 mote = 10^-9 CSPR
   *
   * @example
   * const cspr = Conversions.motesToCSPR('1000000000');
   * console.log(cspr); // Outputs: "1"
   */
  static motesToCSPR(motes: BigNumberish): string {
    const motesBigNumber = BigNumber.from(motes);

    if (motesBigNumber.lt(0)) {
      throw new Error('Motes cannot be negative number');
    }

    const resultStr = BigInt(motesBigNumber.toHexString()).toString();

    const integerPart = resultStr.slice(0, -9) || '0';
    const decimalPart = resultStr.slice(-9).padStart(9, '0');

    let end = decimalPart.length;
    while (end > 0 && decimalPart[end - 1] === '0') end--;

    return end === 0
      ? integerPart
      : `${integerPart}.${decimalPart.slice(0, end)}`;
  }
}
