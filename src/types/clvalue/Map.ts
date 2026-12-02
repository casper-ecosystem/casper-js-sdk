import { concat } from '@ethersproject/bytes';

import { CLTypeMap, TypeID } from './cltype';
import type { CLType } from './cltype';
import { CLValue, IResultWithBytes } from './CLValue';
import { CLValueTuple2 } from './Tuple2';
import { CLValueUInt32 } from './Numeric';
import { CLValueParser } from './Parser';
import { containsAny, holdsAnyValue, minEncodedSize } from './encodedSize';
import { toBytesU32 } from '../ByteConverters';
import { Conversions } from '../Conversions';
import { toError } from '../../utils/errors';

const hex = (bytes: Uint8Array): string => Conversions.encodeBase16(bytes);

function sameType(a: CLType, b: CLType): boolean {
  return a === b || hex(a.toBytes()) === hex(b.toBytes());
}

function typeMismatch(declared: CLType, actual: CLType): boolean {
  return declared.getTypeID() !== TypeID.Any && !sameType(declared, actual);
}

/**
 * Represents a Map value in the Casper type system.
 * This class manages key-value pairs, providing efficient access and manipulation.
 */
export class CLValueMap {
  /**
   * The type of the map.
   */
  private type: CLTypeMap;

  /**
   * The data stored in the map as an array of CLValueTuple2.
   */
  private data: CLValueTuple2[];

  /**
   * An indexed representation of the map data for faster lookups.
   */
  private indexedData: Map<string, CLValue> = new Map();

  private keyHexes: Set<string> = new Set();

  /** Which key (by bytes) owns each display string in `indexedData`. */
  private displayOwners: Map<string, string> = new Map();

  /** Entry count read from the wire when decoding stopped early on `Any`. */
  private declaredCount?: number;

  /**
   * Initializes a new instance of the CLValueMap class.
   * @param mapType - The CLTypeMap representing the type of the map.
   * @param data - Optional array of CLValueTuple2 representing the map entries.
   * @param indexedData - Optional Map of string keys to CLValues for faster lookups.
   */
  constructor(
    mapType: CLTypeMap,
    data?: CLValueTuple2[],
    indexedData?: Map<string, CLValue>
  ) {
    this.type = mapType;
    this.data = data ?? [];
    this.indexedData = indexedData ?? new Map();
    this.data.forEach(t => {
      const keyHex = hex(t.inner1.bytes());
      this.keyHexes.add(keyHex);
      const display = t.inner1.toString();
      if (!this.displayOwners.has(display)) {
        this.displayOwners.set(display, keyHex);
      }
    });
  }

  /**
   * Converts the map to its byte representation.
   * @returns A Uint8Array representing the bytes of the map, including its size and key-value pairs.
   */
  bytes(): Uint8Array {
    const kvBytes = Array.from(this.data).map(element => {
      const byteKey = element.inner1.bytes();
      const byteVal = element.inner2.bytes();
      return concat([byteKey, byteVal]);
    });

    return concat([
      toBytesU32(this.declaredCount ?? this.data.length),
      ...kvBytes
    ]);
  }

  /**
   * Returns the map as a plain JavaScript object.
   * @returns A Record with string keys and CLValue values.
   */
  public getMap(): Record<string, CLValue> {
    const result: Record<string, CLValue> = {};
    this.indexedData.forEach((v, k) => {
      Object.defineProperty(result, k, {
        value: v,
        enumerable: true,
        writable: true,
        configurable: true
      });
    });
    return result;
  }

  /**
   * Returns the map data as an array of CLValueTuple2.
   * @returns An array of CLValueTuple2 representing the map entries.
   */
  public getData(): CLValueTuple2[] {
    return [...this.data];
  }

  /**
   * Provides a string representation of the map.
   * @returns A string representation of the map entries.
   */
  public toString(): string {
    return this.data
      .map(
        t =>
          `(${JSON.stringify(t.inner1.toString())}=${JSON.stringify(
            t.inner2.toString()
          )})`
      )
      .join('');
  }

  /**
   * Converts the instance to a JSON-compatible map.
   *
   * @returns {any} A Map object representing the instance's key-value pairs.
   *
   * This method iterates over the `data` property, extracting key-value
   * pairs from each tuple and storing them in a new Map.
   */
  public toJSON(): any {
    const map = new Map();

    this.data.forEach(tuple2 => {
      const [k, v] = tuple2.value();
      map.set(k, v);
    });

    return map;
  }

  /**
   * Finds a value in the map by key.
   * @param key - The key to search for.
   * @returns A tuple containing the found value (or undefined) and a boolean indicating if the key was found.
   */
  public find(key: string): [CLValue | undefined, boolean] {
    const value = this.indexedData.get(key);
    return [value, value !== undefined];
  }

  /**
   * Gets a value from the map by key.
   * @param key - The key to search for.
   * @returns The found CLValue or undefined if the key doesn't exist.
   */
  public get(key: string): CLValue | undefined {
    return this.indexedData.get(key);
  }

  /**
   * Finds any value in the map that matches one of the provided keys.
   * @param keys - An array of keys to search for.
   * @returns A tuple containing the first found value (or undefined) and a boolean indicating if any key was found.
   */
  public findAny(keys: string[]): [CLValue | undefined, boolean] {
    for (const key of keys) {
      const value = this.indexedData.get(key);
      if (value !== undefined) {
        return [value, true];
      }
    }
    return [undefined, false];
  }

  /**
   * Returns the number of entries in the map.
   * @returns The number of entries in the map.
   */
  public length(): number {
    return this.data.length;
  }

  /**
   * Appends a new key-value pair to the map.
   * @param key - The key CLValue to append.
   * @param val - The value CLValue to append.
   * @returns null if successful, or an Error if the types are invalid or the key already exists.
   */
  public append(key: CLValue, val: CLValue): Error | null {
    return this.addEntry(key, val, false);
  }

  /**
   * A repeated key is accepted only while decoding, where the node's `BTreeMap` accepts it
   * too; string lookups then see its last value, and a different key whose display string
   * collides never replaces the entry that claimed that string first.
   */
  private addEntry(
    key: CLValue,
    val: CLValue,
    allowRepeatedKey: boolean
  ): Error | null {
    if (typeMismatch(this.type.key, key.type)) {
      return new Error('invalid key type');
    }
    if (typeMismatch(this.type.val, val.type)) {
      return new Error('invalid value type');
    }

    const keyHex = hex(key.bytes());
    if (!allowRepeatedKey && this.keyHexes.has(keyHex)) {
      return new Error('map key already exists');
    }

    const tuple = CLValue.newCLTuple2(key, val).tuple2;

    if (!tuple) {
      return new Error('no tuple');
    }

    this.data.push(tuple);
    this.keyHexes.add(keyHex);
    this.declaredCount = undefined;

    const display = key.toString();
    const owner = this.displayOwners.get(display);
    if (owner === undefined || owner === keyHex) {
      this.displayOwners.set(display, keyHex);
      this.indexedData.set(display, val);
    }
    return null;
  }

  /**
   * Creates a CLValueMap instance from a Uint8Array.
   * Parses the byte array to interpret the size of the map and each key-value pair.
   * @param bytes - The Uint8Array containing the byte representation of the Map value.
   * @param mapType - The CLTypeMap representing the type of the map.
   * @returns An object containing the new CLValueMap instance and any remaining bytes.
   */
  public static fromBytes(
    bytes: Uint8Array,
    mapType: CLTypeMap
  ): IResultWithBytes<CLValueMap> {
    const mapResult = new CLValueMap(mapType);

    const { result: u32, bytes: u32Bytes } = CLValueUInt32.fromBytes(bytes);
    const size = u32.toNumber();
    let remainder = u32Bytes;

    if (size === 0) {
      return { result: mapResult, bytes: remainder };
    }

    const mayRunOutOnAny = containsAny(mapType.key) || containsAny(mapType.val);
    const minEntrySize =
      minEncodedSize(mapType.key) + minEncodedSize(mapType.val);
    if (minEntrySize === 0 && !mayRunOutOnAny) {
      throw new Error(
        `CLValueMap.fromBytes: ${size} entries of zero-width key and value types`
      );
    }
    if (size * minEntrySize > remainder.length) {
      throw new Error(
        `CLValueMap.fromBytes: count ${size} exceeds the ${remainder.length} bytes left`
      );
    }

    let lastHeldAny = false;
    for (let i = 0; i < size; i++) {
      // A decoded `Any` consumed every remaining byte, so the entries left have none.
      if (lastHeldAny && remainder.length === 0) {
        mapResult.declaredCount = size;
        break;
      }
      try {
        const keyVal = CLValueParser.fromBytesByType(remainder, mapType.key);
        remainder = keyVal?.bytes ?? [];

        const valVal = CLValueParser.fromBytesByType(keyVal.bytes, mapType.val);
        remainder = valVal?.bytes ?? [];

        const err = mapResult.addEntry(keyVal.result, valVal.result, true);
        if (err) throw err;
        lastHeldAny =
          mayRunOutOnAny &&
          (holdsAnyValue(keyVal.result) || holdsAnyValue(valVal.result));
      } catch (e) {
        // Continuing would leave `remainder` advanced past a key whose value
        // failed to parse: the caller gets a map missing entries and a byte
        // offset mid-entry, misaligning everything decoded after it.
        throw new Error(
          `CLValueMap.fromBytes: Failed to parse map entry ${i}: ${
            toError(e).message
          }`,
          { cause: e }
        );
      }
    }

    return { result: mapResult, bytes: remainder };
  }
}
