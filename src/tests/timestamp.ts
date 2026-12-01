import { expect, vi } from 'vitest';

/** Valid except for the missing `Z`, which `new Date` would read as local time. */
export const ZLESS_TIMESTAMP = '2026-01-01T00:00:00.000';

const REJECTED = /Timestamp must be a UTC ISO 8601 string/;

const messages = (error: unknown): string[] =>
  error instanceof Error ? [error.message, ...messages(error.cause)] : [];

/**
 * Asserts `parse` produced nothing because `Timestamp.fromJSON` rejected a member.
 * The reason may be thrown (in the error or its `cause` chain) or, under typedjson's
 * default error handler, only logged; either satisfies this, a parsed result does not.
 */
export function expectTimestampRejected(parse: () => unknown): void {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    let result: unknown;
    let thrown: unknown;
    try {
      result = parse();
    } catch (e) {
      thrown = e;
    }
    expect(result).toBeUndefined();
    const reasons = [
      ...messages(thrown),
      ...consoleError.mock.calls.flatMap(([logged]) => messages(logged))
    ];
    expect(reasons.some(reason => REJECTED.test(reason))).toBe(true);
  } finally {
    consoleError.mockRestore();
  }
}
