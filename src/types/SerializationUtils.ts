import { TypedJSON } from 'typedjson';
import { Args } from './Args';
import { Conversions } from './Conversions';
import { CLValueUInt512 } from './clvalue';
import { IDisabledVersion } from './ContractPackage';
import { isLenientRead } from './lenientRead';

/**
 * Serializes a `Uint8Array` into a hexadecimal string.
 *
 * @param bytes The `Uint8Array` to be serialized.
 * @returns A base-16 encoded string of the provided byte array.
 */
export const byteArrayJsonSerializer: (bytes: Uint8Array) => string = (
  bytes: Uint8Array
) => {
  return Conversions.encodeBase16(bytes);
};

/**
 * Serializes a `Uint8Array` into a hexadecimal string, but only if the value is not `undefined`.
 *
 * @param bytes The `Uint8Array` to be serialized (or `undefined`).
 * @returns A base-16 encoded string of the provided byte array, or `undefined` if input is `undefined`.
 *
 * @note It's suggested to swap the names of this function with `byteArrayJsonSerializer` for better clarity. This function handles `undefined` inputs, while `byteArrayJsonSerializer` should handle only `Uint8Array` directly.
 */
export const undefinedSafeByteArrayJsonSerializer: (
  bytes: Uint8Array | undefined
) => string | undefined = (bytes: Uint8Array | undefined) => {
  if (!bytes) {
    return undefined;
  }
  return Conversions.encodeBase16(bytes);
};

/**
 * Deserializes a hexadecimal string into a `Uint8Array`.
 *
 * @param str The base-16 encoded string to be deserialized.
 * @returns The decoded `Uint8Array` corresponding to the hexadecimal string.
 */
export const byteArrayJsonDeserializer: (str: string) => Uint8Array = (
  str: string
) => {
  return Conversions.decodeBase16(str);
};

/**
 * Deserializes a hexadecimal string into a `Uint8Array`, but only if the value is not `undefined`.
 *
 * @param str The base-16 encoded string to be deserialized (or `undefined`).
 * @returns The decoded `Uint8Array` corresponding to the hexadecimal string, or `undefined` if input is `undefined`.
 */
export const undefinedSafeByteArrayJsonDeserializer: (
  str: string | undefined
) => Uint8Array | undefined = (str: string | undefined) => {
  if (!str) {
    return undefined;
  }
  return Conversions.decodeBase16(str);
};

const MS_PER_YEAR = 31_557_600_000;
const MS_PER_MONTH = 2_630_016_000;
const MS_PER_DAY = 86_400_000;

/**
 * Formats a time-to-live in milliseconds the way the node does (Rust `humantime`),
 * e.g. `"1month 13h 26m 24s"`, `"2days"`, `"1s 1ms"`.
 *
 * @param ttl The TTL in milliseconds, a non-negative safe integer.
 * @returns The human-readable TTL, `"0s"` for zero.
 * @throws Error if `ttl` is not a non-negative safe integer.
 */
export const humanizerTTL = (ttl: number): string => {
  if (!Number.isSafeInteger(ttl) || ttl < 0) {
    throw new Error(`Invalid TTL: ${ttl}`);
  }
  if (ttl === 0) {
    return '0s';
  }
  const parts: string[] = [];
  let rest = ttl;
  const take = (ms: number, unit: string, plural: boolean) => {
    const n = Math.floor(rest / ms);
    rest -= n * ms;
    if (n > 0) {
      parts.push(`${n}${unit}${plural && n > 1 ? 's' : ''}`);
    }
  };
  take(MS_PER_YEAR, 'year', true);
  take(MS_PER_MONTH, 'month', true);
  take(MS_PER_DAY, 'day', true);
  take(3_600_000, 'h', false);
  take(60_000, 'm', false);
  take(1000, 's', false);
  take(1, 'ms', false);
  return parts.join(' ');
};

const UNIT_MS: Record<string, number> = Object.create(null);
const defineUnit = (ms: number, names: string[]) =>
  names.forEach(n => (UNIT_MS[n] = ms));
defineUnit(1, ['millis', 'msec', 'ms']);
defineUnit(1000, ['seconds', 'second', 'secs', 'sec', 's']);
defineUnit(60_000, ['minutes', 'minute', 'min', 'mins', 'm']);
defineUnit(3_600_000, ['hours', 'hour', 'hr', 'hrs', 'h']);
defineUnit(MS_PER_DAY, ['days', 'day', 'd']);
defineUnit(604_800_000, ['weeks', 'week', 'w']);
defineUnit(MS_PER_MONTH, ['months', 'month', 'M']);
defineUnit(MS_PER_YEAR, ['years', 'year', 'y']);

/**
 * Parses a node-format (Rust `humantime`) duration such as `"1h 30m"` or `"2days"` into
 * milliseconds. Units are case-sensitive; a fraction is accepted
 * only if it resolves to a whole number of milliseconds.
 *
 * @param ttl The human-readable duration.
 * @returns The TTL in milliseconds.
 * @throws Error if the string is not a valid duration or exceeds the safe integer range.
 */
export const dehumanizerTTL = (ttl: string): number => {
  const fail = () => new Error(`Invalid TTL: ${JSON.stringify(ttl)}`);
  const source = ttl.trimEnd();
  if (source.trim() === '') {
    throw fail();
  }
  const isSpace = (c: string) => /\s/.test(c);
  const isDigit = (c: string) => c >= '0' && c <= '9';
  const isLetter = (c: string) =>
    (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
  let pos = 0;
  let total = 0;
  const skipSpace = () => {
    while (pos < source.length && isSpace(source[pos])) pos++;
  };
  skipSpace();
  while (pos < source.length) {
    // Like humantime, whitespace between digits joins them: "1 000ms" is 1000 ms.
    let digits = '';
    while (pos < source.length && isDigit(source[pos])) {
      digits += source[pos++];
      skipSpace();
    }
    if (digits === '') throw fail();
    const value = Number(digits);
    let fraction = '';
    if (source[pos] === '.') {
      if (!isDigit(source[pos - 1])) throw fail();
      pos++;
      while (pos < source.length && isDigit(source[pos]))
        fraction += source[pos++];
      if (fraction === '' || fraction.length > 9) throw fail();
      skipSpace();
    }
    const unitStart = pos;
    while (pos < source.length && isLetter(source[pos])) pos++;
    const ms = UNIT_MS[source.slice(unitStart, pos)];
    if (pos === unitStart || ms === undefined) throw fail();
    // Integer arithmetic keeps "1.001s" exact; a sub-millisecond remainder is rejected.
    // BigInt: a 9-digit fraction times a year or month exceeds 2^53.
    const scale = BigInt('1' + '0'.repeat(fraction.length));
    const scaled = BigInt(fraction || '0') * BigInt(ms);
    if (scaled % scale !== BigInt(0)) throw fail();
    total += value * ms + Number(scaled / scale);
    if (!Number.isSafeInteger(total)) throw fail();
    skipSpace();
  }
  return total;
};

/**
 * Deserializes an array of runtime arguments to a `RuntimeArgs` object.
 *
 * @param arr The array of serialized runtime arguments or a Named wrapper.
 * @returns A `RuntimeArgs` object containing the deserialized arguments.
 * @throws Error if the input format is invalid.
 */
export const deserializeArgs = (arr: any): Args | undefined => {
  if (isLenientRead()) return deserializeArgsOrUndefined(arr);

  const raSerializer = new TypedJSON(Args, {
    errorHandler: error => {
      throw error;
    }
  });

  if (arr.Named && Array.isArray(arr.Named)) {
    // If the arguments are wrapped in a "Named" property
    return raSerializer.parse({ args: arr.Named });
  }

  if (Array.isArray(arr)) {
    // If the input is directly an array of arguments
    return raSerializer.parse({ args: arr });
  }

  throw new Error('Invalid argument format for deserialization.');
};

const deserializeArgsOrUndefined = (arr: any): Args | undefined => {
  try {
    const list = Array.isArray(arr) ? arr : arr?.Named;
    if (!Array.isArray(list)) return undefined;
    return new TypedJSON(Args, {
      errorHandler: error => {
        throw error;
      }
    }).parse({ args: list });
  } catch {
    return undefined;
  }
};

/**
 * Serializes a `RuntimeArgs` object to a byte array or an object representation.
 *
 * This function converts the `RuntimeArgs` (or `Args`) object into a serialized format.
 * If `asNamed` is set to `true`, the serialized arguments are wrapped in a `Named` property
 * for more structured output. Otherwise, the plain array of serialized arguments is returned.
 *
 * @param ra - The `Args` object to be serialized. It contains the runtime arguments.
 * @param asNamed - A boolean flag indicating whether to wrap the serialized output in a `Named` property. Defaults to `false`.
 * @returns A serialized representation of the runtime arguments.
 * If `asNamed` is `true`, the output is an object with a `Named` property. Otherwise, it is a plain array.
 *
 */
export const serializeArgs = (ra: Args, asNamed = false) => {
  const raSerializer = new TypedJSON(Args);
  const json = raSerializer.toPlainJson(ra);
  const argsArray = Object.values(json as any)[0];

  if (asNamed) {
    return {
      Named: argsArray
    };
  }

  return argsArray;
};

/**
 * Deserializes era-end rewards into a Map. Accepts the node's object form
 * (`{ "<public key hex>": ["<u512>", ...] }`) and an array of `[key, values]` pairs.
 * @param json - The rewards JSON.
 * @returns A Map where each key corresponds to an array of CLValueUInt512 rewards.
 * @throws Will throw an error if the input is malformed or duplicate keys are detected.
 */
export const deserializeRewards = (json: unknown): Map<any, any> => {
  const publicKeyHex = /^(01[0-9a-fA-F]{64}|02[0-9a-fA-F]{66})$/;
  let entries: unknown[];
  if (Array.isArray(json)) {
    entries = json;
  } else if (json !== null && typeof json === 'object') {
    entries = Object.entries(json);
  } else {
    throw new Error('Invalid rewards: expected an object or an array of pairs');
  }

  const parsed = new Map<string, CLValueUInt512[]>();
  const seen = new Set<string>();
  for (const entry of entries) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== 'string' ||
      !publicKeyHex.test(entry[0]) ||
      !Array.isArray(entry[1])
    ) {
      throw new Error('Invalid rewards entry');
    }
    const canonical = entry[0].toLowerCase();
    if (seen.has(canonical)) {
      throw Error(`Duplicate key exists.`);
    }
    seen.add(canonical);
    parsed.set(
      entry[0],
      entry[1].map((item: string | number) => CLValueUInt512.fromJSON(item))
    );
  }

  return parsed;
};

/**
 * Serializes a Map of rewards into an array format suitable for JSON storage.
 * @param map - A Map where each key corresponds to an array of CLValueUInt512 rewards.
 * @returns An array where each element is a tuple containing a key and an array of rewards in JSON format.
 */
export const serializeRewards = (map: Map<string, CLValueUInt512[]>) => {
  return Array.from(map, ([key, value]) => {
    const serializedValue = value.map(item => item.toJSON());
    return [key, serializedValue];
  });
};

/**
 * Parses disabled versions into a standardized array of tuples.
 *
 * @param disabledVersions - The input array, which can be:
 *   - An array of tuples (`[number, number][]`), or
 *   - An array of objects with `protocol_version_major` and `contract_version` properties.
 * @returns An array of tuples (`[number, number][]`) representing `[protocol_version_major, contract_version]`.
 */
export const deserializeDisabledVersions = (
  disabledVersions: [number, number][] | IDisabledVersion[]
): [number, number][] => {
  // V2 Compatible
  if (Array.isArray(disabledVersions) && Array.isArray(disabledVersions[0])) {
    return disabledVersions as [number, number][];
  }

  // V1 Compatible
  return (disabledVersions as IDisabledVersion[]).map(
    ({ protocol_version_major, contract_version }) => [
      protocol_version_major,
      contract_version
    ]
  );
};
