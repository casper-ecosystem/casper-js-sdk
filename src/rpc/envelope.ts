import { IDValue } from './id_value';
import { HttpError, RpcError } from './error';

let counter = 0;

export function nextRequestId(): IDValue {
  counter = (counter + 1) % Number.MAX_SAFE_INTEGER;
  return IDValue.fromString(String(counter));
}

/** Checks only what the response carries, so handlers that omit `id` or `jsonrpc` keep working. */
export function assertResponseEnvelope(
  resp: unknown,
  requestId: IDValue,
  strictId = false
): void {
  const r = resp as Record<string, unknown> | null | undefined;
  const version = (r?.jsonrpc ?? r?.version) as unknown;
  if (version !== undefined && version !== null && version !== '2.0') {
    throw new Error(
      `RPC response has jsonrpc ${JSON.stringify(version)}, expected 2.0`
    );
  }

  if (!strictId) return;

  const id = r?.id;
  if (id === undefined || id === null) return;

  const got =
    id instanceof IDValue
      ? id.toString()
      : typeof id === 'string' || typeof id === 'number'
        ? String(id)
        : undefined;
  if (got !== requestId.toString()) {
    throw new Error(
      `RPC response id mismatch: sent ${requestId.toString()}, got ${String(got)}`
    );
  }
}

/** Wraps a JSON-RPC `error` member; throws a plain `Error` when its `code` is not an integer. */
export function toRpcFailure(error: unknown): HttpError<RpcError> {
  const e = error as { code?: unknown; message?: unknown; data?: unknown };
  if (!e || typeof e !== 'object' || !Number.isInteger(e.code)) {
    throw new Error(
      `RPC error body is malformed: ${JSON.stringify(error)} has no integer code`
    );
  }
  const code = e.code as number;
  const message = typeof e.message === 'string' ? e.message : '';
  return new HttpError(code, new RpcError(code, message, e.data));
}
