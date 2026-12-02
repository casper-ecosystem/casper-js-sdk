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

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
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

interface Hop {
  status: number;
  statusText: string;
  location?: string | null;
  opaque: boolean;
}

class RedirectError extends Error {}

class OversizeError extends Error {}

export class HttpHandler implements IHandler {
  private endpoint: string;
  private client: 'axios' | 'fetch';
  private httpClient?: AxiosInstance;
  private referrer?: string;
  private customHeaders: Record<string, string> = {};
  private requestTimeout = DEFAULT_REQUEST_TIMEOUT_MS;
  private maxResponseSize = DEFAULT_MAX_RESPONSE_SIZE;

  constructor(endpoint: string, client: 'axios' | 'fetch' = 'axios') {
    this.endpoint = endpoint;
    this.client = client;
    if (client === 'axios') {
      this.httpClient = axios.create({ adapter: 'fetch' });
    }
  }

  setCustomHeaders(headers: Record<string, string>) {
    this.customHeaders = headers;
  }

  setReferrer(url: string) {
    this.referrer = url;
  }

  /**
   * Sets the per-request timeout in milliseconds (default 30 000). It covers
   * the whole exchange, including reading the response body.
   * @throws {RangeError} unless `ms` is a positive safe integer.
   */
  setRequestTimeout(ms: number) {
    assertPositiveSafeInteger('request timeout', ms);
    this.requestTimeout = ms;
  }

  /**
   * Sets the largest accepted response body in bytes (default 64 MiB).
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
          const config: AxiosRequestConfig = {
            method: 'POST',
            url,
            headers: { 'Content-Type': 'application/json', ...headers },
            data: body,
            timeout: Math.max(1, deadline - Date.now()),
            // The cap is enforced by readBodyText: axios's maxContentLength
            // errors inside Response.text(), which Chromium reports as a network error.
            responseType: 'stream',
            ...(manual ? { maxRedirects: 0, validateStatus: () => true } : {})
          };
          const res =
            await this.httpClient!.request<ReadableStream<Uint8Array> | null>(
              config
            );
          return {
            status: res.status,
            statusText: res.statusText,
            location: res.headers?.['location'] as string | undefined,
            opaque: res.status === 0,
            body: res.data ?? null,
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
        async () => ''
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
    const timer = setTimeout(() => {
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
      clearTimeout(timer);
    }
  }

  /**
   * Sends once without custom headers; with them, follows 307/308 itself so
   * the headers only ever reach the endpoint's own origin.
   */
  private async followRedirects<R extends Hop>(
    send: (
      url: string,
      headers: Record<string, string>,
      manual: boolean
    ) => Promise<R>
  ): Promise<R> {
    if (Object.keys(this.customHeaders).length === 0) {
      return await send(this.endpoint, {}, false);
    }

    const origin = new URL(this.endpoint).origin;
    let url = this.endpoint;
    for (let hop = 0; ; hop++) {
      const sameOrigin = new URL(url).origin === origin;
      const result = await send(
        url,
        sameOrigin ? this.customHeaders : {},
        true
      );

      if (result.opaque) {
        throw new RedirectError(
          `${ErrProcessHttpRequest.message}, details: redirect target is hidden by the platform`
        );
      }
      if (result.status < 300 || result.status >= 400) return result;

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
    const secrets = new Set<string>(Object.values(this.customHeaders));
    try {
      new URL(this.endpoint).searchParams.forEach(value => secrets.add(value));
    } catch {
      // an unparsable endpoint has no query values to hide
    }
    let out = text;
    for (const secret of Array.from(secrets)) {
      if (!secret) continue;
      for (const form of [secret, encodeURIComponent(secret)]) {
        out = out.split(form).join('[redacted]');
      }
    }
    return out;
  }

  /** Copy of `err` with only name, code and a redacted message; drops config, headers and the cause chain. */
  private sanitize(err: unknown): Error {
    const source = toError(err);
    const copy = new Error(this.redact(source.message));
    copy.name = source.name;
    const code = (source as { code?: unknown }).code;
    if (code !== undefined) (copy as { code?: unknown }).code = code;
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
