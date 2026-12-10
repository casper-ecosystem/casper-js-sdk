import { TypedJSON } from 'typedjson';
import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';

import { HttpError } from './error';
import { RpcRequest } from './request';
import { RpcResponse } from './response';
import { IHandler } from './client';
import { toError } from '../utils/errors';
import { parseJsonLossless } from '../utils/json';

export const ErrParamsJsonStringifyHandler = new Error(
  "failed to stringify json rpc request's params"
);
export const ErrProcessHttpRequest = new Error('failed to send http request');
export const ErrReadHttpResponseBody = new Error(
  'failed to read http response body'
);
export const ErrRpcResponseUnmarshal = new Error(
  'failed to unmarshal rpc response'
);

const DEFAULT_REQUEST_TIMEOUT_MS = 300_000;
const MAX_TIMER_MS = 2_147_483_647;
const DEFAULT_MAX_RESPONSE_SIZE = 64 * 1024 * 1024;

const oversizeMessage = (max: number) =>
  `${ErrReadHttpResponseBody.message}, details: response body exceeds the limit of ${max} bytes`;

const assertPositiveSafeInteger = (name: string, value: number) => {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer`);
  }
};

const utf8Length = (text: string): number => {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
};

const MAX_REDIRECTS = 5;
const MAX_CAUSE_DEPTH = 5;
/** Header and query values shorter than this are left in messages unless their name looks like a credential. */
const MIN_SECRET_LENGTH = 6;
const CREDENTIAL_NAME = /auth|key|token|secret|pass|cookie|session|sig/i;
const NETWORK_ERROR_FIELDS = [
  'code',
  'errno',
  'syscall',
  'address',
  'port',
  'hostname'
] as const;

const supportsResponseStreams = (): boolean => {
  try {
    return typeof new Response('').body?.getReader === 'function';
  } catch {
    return false;
  }
};

const safeDecode = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

interface Hop {
  status: number;
  statusText: string;
  location?: string | null;
  opaque: boolean;
  /** Releases the response body when the hop is not returned. */
  discard(): Promise<void>;
}

class RedirectError extends Error {}

class OversizeError extends Error {}

export class HttpHandler implements IHandler {
  private endpoint: string;
  private client: 'axios' | 'fetch';
  private httpClient?: AxiosInstance;
  private responseStreams = false;
  private referrer?: string;
  private customHeaders: Record<string, string> = {};
  private redirectPolicy: 'same-origin' | 'platform' = 'same-origin';
  private requestTimeout = DEFAULT_REQUEST_TIMEOUT_MS;
  private maxResponseSize = DEFAULT_MAX_RESPONSE_SIZE;

  constructor(endpoint: string, client: 'axios' | 'fetch' = 'axios') {
    this.endpoint = endpoint;
    this.client = client;
    if (client === 'axios') {
      this.responseStreams = supportsResponseStreams();
      // Pinned so axios judges stream support from the Response checked above.
      this.httpClient = axios.create({
        adapter: 'fetch',
        env: {
          Response: globalThis.Response as NonNullable<
            AxiosRequestConfig['env']
          >['Response']
        }
      });
    }
  }

  setCustomHeaders(headers: Record<string, string>) {
    this.customHeaders = headers;
  }

  /**
   * Redirect handling with custom headers set. `'same-origin'` (default) follows 307/308 itself
   * and keeps the headers on the endpoint's origin; `'platform'` lets fetch follow any redirect
   * and forward the headers wherever it leads.
   * @throws {TypeError} for any other value.
   */
  setRedirectPolicy(policy: 'same-origin' | 'platform') {
    if (policy !== 'same-origin' && policy !== 'platform') {
      throw new TypeError(
        "redirect policy must be 'same-origin' or 'platform'"
      );
    }
    this.redirectPolicy = policy;
  }

  setReferrer(url: string) {
    this.referrer = url;
  }

  /**
   * Sets the timeout for the whole exchange, body included, in milliseconds (default 300 000).
   * `0` turns it off.
   * @throws {RangeError} unless `ms` is `0` or an integer from 1 to 2 147 483 647.
   */
  setRequestTimeout(ms: number) {
    if (!Number.isInteger(ms) || ms < 0 || ms > MAX_TIMER_MS) {
      throw new RangeError(
        `request timeout must be 0 (off) or an integer from 1 to ${MAX_TIMER_MS} ms`
      );
    }
    this.requestTimeout = ms;
  }

  /**
   * Sets the largest accepted response body in bytes (default 64 MiB). Where the
   * platform has no response body streams (React Native), a body without
   * Content-Length is checked only after it is fully read; there only the timeout bounds memory.
   * @throws {RangeError} unless `bytes` is a positive safe integer.
   */
  setMaxResponseSize(bytes: number) {
    assertPositiveSafeInteger('max response size', bytes);
    this.maxResponseSize = bytes;
  }

  /** @throws {HttpError, Error} */
  async processCall(params: RpcRequest): Promise<RpcResponse> {
    const serializer = new TypedJSON(RpcRequest);
    let body: string;

    try {
      body = serializer.stringify(params);
    } catch (err) {
      throw new Error(
        `${ErrParamsJsonStringifyHandler.message}, details: ${
          toError(err).message
        }`,
        { cause: err }
      );
    }

    if (this.client === 'axios') {
      return await this.processAxiosRequest(body);
    } else {
      return await this.processFetchRequest(body);
    }
  }

  private async processAxiosRequest(body: string): Promise<RpcResponse> {
    const deadline = Date.now() + this.requestTimeout;
    let text: string;

    try {
      const response = await this.followRedirects(
        async (url, headers, manual) => {
          // Aborting is what releases a discarded hop: cancelling axios's wrapped
          // stream waits on a read of the source that may never settle.
          const hop = new AbortController();
          const config: AxiosRequestConfig = {
            method: 'POST',
            url,
            headers: { 'Content-Type': 'application/json', ...headers },
            data: body,
            signal: hop.signal,
            timeout:
              this.requestTimeout === 0
                ? 0
                : Math.max(1, deadline - Date.now()),
            // The cap is enforced by readBodyText: axios's maxContentLength
            // errors inside Response.text(), which Chromium reports as a network error.
            responseType: this.responseStreams ? 'stream' : 'text',
            ...(manual ? { maxRedirects: 0, validateStatus: () => true } : {})
          };
          const res = await this.httpClient!.request<
            ReadableStream<Uint8Array> | string | null
          >(config);
          const data = res.data ?? null;
          return {
            status: res.status,
            statusText: res.statusText,
            location: res.headers?.['location'] as string | undefined,
            opaque: res.status === 0,
            body: typeof data === 'string' ? null : data,
            discard: async () => hop.abort(),
            // A null stream is a response without a body.
            text: typeof data === 'string' ? data : '',
            contentLength: res.headers?.['content-length'] as string | undefined
          };
        }
      );
      if (response.status < 200 || response.status >= 300) {
        throw new HttpError(response.status, new Error(response.statusText));
      }
      text = await this.readBodyText(
        response.body,
        response.contentLength,
        async () => response.text
      );
    } catch (err) {
      if (axios.isAxiosError(err) && err.response) {
        throw new HttpError(
          err.response.status,
          new Error(err.response.statusText)
        );
      }
      if (
        err instanceof HttpError ||
        err instanceof RedirectError ||
        err instanceof OversizeError
      ) {
        throw err;
      }
      throw new Error(
        `${ErrProcessHttpRequest.message}, details: ${this.redact(
          toError(err).message
        )}`,
        // eslint-disable-next-line preserve-caught-error -- the raw error carries request config
        { cause: this.sanitize(err) }
      );
    }

    // Lenient like axios's default JSON parsing: invalid JSON is returned as text.
    try {
      return parseJsonLossless(text);
    } catch {
      return text as unknown as RpcResponse;
    }
  }

  private async processFetchRequest(body: string): Promise<RpcResponse> {
    const controller = new AbortController();
    let timedOut = false;
    const timer =
      this.requestTimeout === 0
        ? undefined
        : setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, this.requestTimeout);

    try {
      let response: Response;
      try {
        ({ response } = await this.followRedirects(
          async (url, headers, manual) => {
            const res = await fetch(url, {
              method: 'POST',
              ...(this.referrer ? { referrer: this.referrer } : {}),
              headers: { 'Content-Type': 'application/json', ...headers },
              body,
              signal: controller.signal,
              ...(manual ? { redirect: 'manual' as const } : {})
            });
            return {
              status: res.status,
              statusText: res.statusText,
              location: res.headers.get('location'),
              opaque: res.type === 'opaqueredirect',
              discard: async () => {
                await res.body?.cancel().catch(() => undefined);
              },
              response: res
            };
          }
        ));
      } catch (err) {
        if (err instanceof HttpError || err instanceof RedirectError) {
          throw err;
        }
        throw this.wrapFetchError(err, timedOut);
      }

      if (response.status < 200 || response.status >= 300) {
        throw new HttpError(response.status, new Error(response.statusText));
      }

      let text: string;
      try {
        text = await this.readBodyText(
          response.body,
          response.headers.get('content-length'),
          () => response.text()
        );
      } catch (err) {
        if (timedOut) throw this.wrapFetchError(err, timedOut);
        throw err;
      }
      return parseJsonLossless(text);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  /**
   * Sends once without custom headers or under the `'platform'` policy; otherwise
   * follows 307/308 itself so the headers stay on the endpoint's origin.
   */
  private async followRedirects<R extends Hop>(
    send: (
      url: string,
      headers: Record<string, string>,
      manual: boolean
    ) => Promise<R>
  ): Promise<R> {
    const hasHeaders = Object.keys(this.customHeaders).length > 0;
    if (!hasHeaders || this.redirectPolicy === 'platform') {
      return await send(this.endpoint, this.customHeaders, false);
    }

    // A relative endpoint resolves against the page, as fetch and axios resolve it.
    let url = new URL(
      this.endpoint,
      (globalThis as { location?: { href?: string } }).location?.href
    ).toString();
    const origin = new URL(url).origin;
    for (let hop = 0; ; hop++) {
      const sameOrigin = new URL(url).origin === origin;
      const result = await send(
        url,
        sameOrigin ? this.customHeaders : {},
        true
      );

      if (!result.opaque && (result.status < 300 || result.status >= 400)) {
        return result;
      }
      await result.discard();

      if (result.opaque) {
        throw new RedirectError(
          `${ErrProcessHttpRequest.message}, details: redirect target is hidden by the platform; setRedirectPolicy('platform') lets the platform follow it`
        );
      }
      if (result.status !== 307 && result.status !== 308) {
        throw new HttpError(result.status, new Error(result.statusText));
      }
      if (!result.location) {
        throw new HttpError(
          result.status,
          new Error('redirect response without a Location header')
        );
      }
      if (hop >= MAX_REDIRECTS) {
        throw new RedirectError(
          `${ErrProcessHttpRequest.message}, details: too many redirects`
        );
      }
      url = new URL(result.location, url).toString();
    }
  }

  private redact(text: string): string {
    const secrets = new Set<string>();
    const addNamed = (name: string, value: string) => {
      if (value.length >= MIN_SECRET_LENGTH || CREDENTIAL_NAME.test(name)) {
        secrets.add(value);
      }
    };
    for (const [name, value] of Object.entries(this.customHeaders)) {
      addNamed(name, value);
    }
    try {
      const url = new URL(this.endpoint);
      url.searchParams.forEach((value, name) => addNamed(name, value));
      for (const part of [url.username, url.password]) {
        secrets.add(part);
        secrets.add(safeDecode(part));
      }
    } catch {
      // Platforms echo an unparsable URL verbatim, credentials and query included.
      secrets.add(this.endpoint);
    }
    const forms = new Set<string>();
    for (const secret of Array.from(secrets)) {
      if (!secret) continue;
      forms.add(secret);
      forms.add(encodeURIComponent(secret));
    }
    let out = text;
    // Longest first, so a secret containing another is replaced whole.
    for (const form of Array.from(forms).sort((a, b) => b.length - a.length)) {
      out = out.split(form).join('[redacted]');
    }
    return out;
  }

  /** Copy of `err` and its causes (depth-capped): name, redacted message and stack, and network fields, never request config. */
  private sanitize(err: unknown, depth = 0): Error {
    const source = toError(err);
    const cause = (source as { cause?: unknown }).cause;
    const copy = new Error(
      this.redact(source.message),
      cause !== undefined && depth < MAX_CAUSE_DEPTH
        ? { cause: this.sanitize(cause, depth + 1) }
        : undefined
    );
    copy.name = source.name;
    if (source.stack) copy.stack = this.redact(source.stack);
    for (const field of NETWORK_ERROR_FIELDS) {
      const value = (source as unknown as Record<string, unknown>)[field];
      if (value === undefined) continue;
      (copy as unknown as Record<string, unknown>)[field] =
        typeof value === 'string' ? this.redact(value) : value;
    }
    return copy;
  }

  private wrapFetchError(err: unknown, timedOut: boolean): Error {
    const details = timedOut
      ? `request timed out after ${this.requestTimeout} ms (aborted)`
      : this.redact(toError(err).message);
    return new Error(`${ErrProcessHttpRequest.message}, details: ${details}`, {
      cause: this.sanitize(err)
    });
  }

  /** `readWhole` is used only when there is no body stream to read. */
  private async readBodyText(
    body: ReadableStream<Uint8Array> | null,
    contentLength: string | null | undefined,
    readWhole: () => Promise<string>
  ): Promise<string> {
    const max = this.maxResponseSize;
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > max) {
      await body?.cancel().catch(() => undefined);
      throw new OversizeError(oversizeMessage(max));
    }

    if (!body) {
      const text = await readWhole();
      if (utf8Length(text) > max) throw new OversizeError(oversizeMessage(max));
      return text;
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let received = 0;
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > max) {
        await reader.cancel().catch(() => undefined);
        throw new OversizeError(oversizeMessage(max));
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  }
}
