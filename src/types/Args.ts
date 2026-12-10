import { concat } from '@ethersproject/bytes';
import { jsonMapMember, jsonObject } from 'typedjson';

import { CLValue, CLValueParser } from './clvalue';
import {
  expandBuffer,
  fromBytesString,
  toBytesString,
  toBytesU32,
  writeInteger
} from './ByteConverters';

function isWellFormedUtf16(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/** Throws unless `name` is a string that encodes to UTF-8 without substitution. */
function assertArgName(name: unknown): asserts name is string {
  if (typeof name !== 'string') {
    throw new Error(`Invalid arg name: expected a string, got ${typeof name}`);
  }
  if (!isWellFormedUtf16(name)) {
    throw new Error('Invalid arg name: not well-formed UTF-16');
  }
}

function readNamedArg(bytes: Uint8Array): { arg: NamedArg; rest: Uint8Array } {
  if (bytes.length < 4) {
    throw new Error('NamedArg.fromBytes: input shorter than name length');
  }
  const nameLength = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength
  ).getUint32(0, true);
  if (4 + nameLength > bytes.length) {
    throw new Error(
      `NamedArg.fromBytes: name length ${nameLength} exceeds input`
    );
  }
  let name: string;
  try {
    name = fromBytesString(bytes.subarray(4, 4 + nameLength));
  } catch {
    throw new Error('Invalid arg name: not valid UTF-8');
  }
  assertArgName(name);
  const value = CLValueParser.fromBytesWithType(bytes.subarray(4 + nameLength));
  return { arg: new NamedArg(name, value.result), rest: value.bytes };
}

/**
 * Represents a named argument with a name and associated `CLValue`, which can be serialized to bytes.
 */
export class NamedArg {
  /**
   * Creates an instance of NamedArg.
   * @param name - The name of the argument.
   * @param value - The `CLValue` associated with this argument.
   */
  constructor(
    public name: string,
    public value: CLValue
  ) {}

  /**
   * Converts the named argument to a byte array representation.
   * @returns A `Uint8Array` containing the serialized argument name and value.
   */
  public toBytes(): Uint8Array {
    assertArgName(this.name);
    const name = toBytesString(this.name);
    const value = CLValueParser.toBytesWithType(this.value);
    return concat([name, value]);
  }

  /**
   * Converts a `NamedArg` object to a `Uint8Array` for serialization.
   *
   * The method encodes the name of the argument as a UTF-8 string, followed by the serialized
   * bytes of its value. The resulting `Uint8Array` can be used for further processing, such as
   * storage or transmission.
   *
   * @param source - The `NamedArg` object to serialize. It contains a name and a value.
   * @returns A `Uint8Array` representing the serialized `NamedArg`.
   *
   * @example
   * ```typescript
   * const namedArg = new NamedArg("arg1", CLValue.u32(42));
   * const serializedBytes = YourClass.toBytesWithNamedArg(namedArg);
   * console.log(serializedBytes); // Logs the serialized bytes.
   * ```
   */
  public static toBytesWithNamedArg(source: NamedArg): Uint8Array {
    assertArgName(source.name);
    const bufferSize = 1024;
    let buffer = new ArrayBuffer(bufferSize);
    let view = new DataView(buffer);
    let offset = 0;

    const nameBytes = new TextEncoder().encode(source.name);
    if (offset + 4 + nameBytes.length > buffer.byteLength) {
      buffer = expandBuffer(buffer, offset + 4 + nameBytes.length);
      view = new DataView(buffer);
    }
    offset = writeInteger(view, offset, nameBytes.length);
    new Uint8Array(buffer, offset).set(nameBytes);
    offset += nameBytes.length;

    const valueBytes = CLValueParser.toBytesWithType(source.value);
    if (offset + valueBytes.length > buffer.byteLength) {
      buffer = expandBuffer(buffer, offset + valueBytes.length);
    }
    new Uint8Array(buffer, offset).set(valueBytes);
    offset += valueBytes.length;

    return new Uint8Array(buffer, 0, offset);
  }

  /**
   * Creates a `NamedArg` instance from a byte array.
   * @param bytes - The byte array to parse.
   * @returns A `NamedArg` instance.
   */
  public static fromBytes(bytes: Uint8Array): NamedArg {
    return readNamedArg(Uint8Array.from(bytes)).arg;
  }
}

/**
 * Serializes a map of arguments to an array format for JSON.
 * @param map - The map of arguments to serialize.
 * @returns An array where each entry is a key-value pair in JSON format.
 */
const serRA = (map: Map<string, CLValue>) => {
  return Array.from(map, ([key, value]) => [key, CLValueParser.toJSON(value)]);
};

/**
 * Deserializes an array format to a map of arguments.
 * @param _arr - The array of key-value pairs to deserialize.
 * @returns A map containing each key-value pair.
 * @throws Error if a name is not a well-formed string or is duplicated.
 */
const desRA = (_arr: any) => {
  const parsed = new Map<string, CLValue>();
  for (const [name, value] of Array.from<[unknown, any]>(_arr)) {
    assertArgName(name);
    if (parsed.has(name)) {
      throw new Error(`Duplicate arg name: ${JSON.stringify(name)}`);
    }
    parsed.set(name, CLValueParser.fromJSON(value));
  }
  return parsed;
};

/**
 * Represents a set of named arguments (`NamedArg`) for a contract call.
 * Provides methods to serialize, deserialize, and manipulate argument entries.
 */
@jsonObject
export class Args {
  /**
   * The map of argument names to `CLValue` values.
   */
  @jsonMapMember(String, CLValue, {
    serializer: (map: Map<string, CLValue>) => serRA(map),
    deserializer: desRA
  })
  public args: Map<string, CLValue>;

  public getByName(argName: string): CLValue | undefined {
    return this.args.get(argName);
  }

  /**
   * Creates an instance of `Args` from a map of arguments.
   * @param args - A map containing argument names as keys and `CLValue` instances as values.
   */
  constructor(args: Map<string, CLValue>) {
    this.args = args;
  }

  /**
   * Creates an `Args` instance from an object.
   * @param args - An object containing argument names as keys and `CLValue` instances as values.
   * @returns A new `Args` instance.
   */
  public static fromMap(args: Record<string, CLValue>): Args {
    const map: Map<string, CLValue> = new Map(
      Object.keys(args).map(k => [k, args[k]])
    );
    return new Args(map);
  }

  /**
   * Creates an `Args` instance from an array of `NamedArg` instances.
   * @param namedArgs - An array of `NamedArg` instances.
   * @returns A new `Args` instance.
   */
  public static fromNamedArgs(namedArgs: NamedArg[]): Args {
    const map = new Map<string, CLValue>();
    for (const { name, value } of namedArgs) map.set(name, value);
    return new Args(map);
  }

  /**
   * Inserts a new argument into the map.
   * @param key - The argument name.
   * @param value - The `CLValue` for the argument.
   */
  public insert(key: string, value: CLValue) {
    this.args.set(key, value);
  }

  /**
   * Converts the arguments to a byte array.
   * The format includes the number of arguments followed by each argument in bytes.
   * @returns A `Uint8Array` containing the serialized arguments.
   */
  public toBytes(): Uint8Array {
    const vec = Array.from(this.args.entries()).map((a: [string, CLValue]) => {
      return new NamedArg(a[0], a[1]);
    });
    const valueByteList = vec.map(e => e.toBytes());
    valueByteList.splice(0, 0, toBytesU32(vec.length));

    return concat(valueByteList);
  }

  /**
   * Creates an `Args` instance from a byte array.
   * @param bytes - The byte array to parse.
   * @returns An `Args` instance.
   */
  public static fromBytes(bytes: Uint8Array): Args {
    if (bytes.length < 4) {
      throw new Error('Args.fromBytes: input shorter than argument count');
    }
    const numArgs = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength
    ).getUint32(0, true);
    // Copied so values that keep views (ByteArray, Hash) do not alias the caller's buffer;
    // not `slice`, which returns a view on a Node Buffer.
    let rest: Uint8Array = Uint8Array.from(bytes.subarray(4));

    const args = new Map<string, CLValue>();

    for (let i = 0; i < numArgs; i++) {
      const read = readNamedArg(rest);
      if (args.has(read.arg.name)) {
        throw new Error(`Duplicate arg name: ${JSON.stringify(read.arg.name)}`);
      }
      args.set(read.arg.name, read.arg.value);
      rest = read.rest;
    }

    if (rest.length > 0) {
      throw new Error(`Args.fromBytes: ${rest.length} trailing byte(s)`);
    }

    return new Args(args);
  }
}
