const DECIMAL = /^(0|[1-9]\d*)$/;

/** Reads a u64 id as a number; accepts the decimal string the lossless parser yields above 2^53. */
export const readTransferId =
  (member: string) =>
  (json: unknown): number | undefined => {
    if (json === null || json === undefined) return undefined;
    if (typeof json === 'number' && Number.isInteger(json) && json >= 0)
      return json;
    if (typeof json === 'string' && DECIMAL.test(json)) return Number(json);
    throw new TypeError(
      `Could not deserialize ${member}: expected an unsigned integer, got ${JSON.stringify(json)}.`
    );
  };

/** Copies the exact decimal id from raw JSON onto `target.exactId`, when the raw value is exact. */
export function withExactId<T extends { exactId?: string }>(
  target: T,
  raw: unknown
): T {
  const id = (raw as { id?: unknown } | null | undefined)?.id;
  const exact =
    typeof id === 'string' && DECIMAL.test(id)
      ? id
      : typeof id === 'number' && Number.isSafeInteger(id) && id >= 0
        ? String(id)
        : undefined;
  if (exact !== undefined) target.exactId = exact;
  return target;
}
