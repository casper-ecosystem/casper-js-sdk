/**
 * Checks that `json` is an object with exactly one key, and that the key is one of `names`.
 * @returns that key
 * @throws Error otherwise, as the node's JSON for a Rust enum always has one variant
 */
export const singleVariantKey = (
  json: unknown,
  names: readonly string[],
  typeName: string
): string => {
  const keys =
    json !== null && typeof json === 'object' && !Array.isArray(json)
      ? Object.keys(json)
      : [];

  if (keys.length !== 1 || !names.includes(keys[0])) {
    throw new Error(
      `${typeName} JSON must hold exactly one variant, got: ${keys.join(', ') || 'none'}`
    );
  }

  return keys[0];
};

/**
 * @returns the only member of `set` that is set
 * @throws Error unless exactly one is set
 */
export const exactlyOne = <T>(
  set: (T | undefined | null)[],
  typeName: string
): T => {
  const present = set.filter((v): v is T => v !== undefined && v !== null);
  if (present.length !== 1) {
    throw new Error(
      `${typeName} must hold exactly one variant, got ${present.length}`
    );
  }
  return present[0];
};
