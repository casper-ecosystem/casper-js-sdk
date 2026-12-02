import { TypedJSON } from 'typedjson';
import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';

import { HttpError } from './error';
import { RpcRequest } from './request';
import { RpcResponse } from './response';
import { IHandler } from './client';
import { toError } from '../utils/errors';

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
    const config: AxiosRequestConfig = {
      method: 'POST',
      url: this.endpoint,
      headers: {
        'Content-Type': 'application/json',
        ...this.customHeaders
      },
      data: body,
      timeout: this.requestTimeout,
      maxContentLength: this.maxResponseSize
    };

    try {
      const response = await this.httpClient!.request<RpcResponse>(config);
      if (response.status < 200 || response.status >= 300) {
        throw new HttpError(response.status, new Error(response.statusText));
      }
      return response.data;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response) {
        throw new HttpError(
          err.response.status,
          new Error(err.response.statusText)
        );
      }
      if (
        axios.isAxiosError(err) &&
        err.message.startsWith('maxContentLength size')
      ) {
        throw new Error(oversizeMessage(this.maxResponseSize), { cause: err });
      }
      throw new Error(
        `${ErrProcessHttpRequest.message}, details: ${toError(err).message}`,
        { cause: err }
      );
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
        response = await fetch(this.endpoint, {
          method: 'POST',
          ...(this.referrer ? { referrer: this.referrer } : {}),
          headers: {
            'Content-Type': 'application/json',
            ...this.customHeaders
          },
          body,
          signal: controller.signal
        });
      } catch (err) {
        throw this.wrapFetchError(err, timedOut);
      }

      if (response.status < 200 || response.status >= 300) {
        throw new HttpError(response.status, new Error(response.statusText));
      }

      let text: string;
      try {
        text = await this.readBodyText(response);
      } catch (err) {
        if (timedOut) throw this.wrapFetchError(err, timedOut);
        throw err;
      }
      return JSON.parse(text);
    } finally {
      clearTimeout(timer);
    }
  }

  private wrapFetchError(err: unknown, timedOut: boolean): Error {
    const details = timedOut
      ? `request timed out after ${this.requestTimeout} ms (aborted)`
      : toError(err).message;
    return new Error(`${ErrProcessHttpRequest.message}, details: ${details}`, {
      cause: err
    });
  }

  private async readBodyText(response: Response): Promise<string> {
    const max = this.maxResponseSize;
    const declared = Number(response.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > max) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error(oversizeMessage(max));
    }

    if (!response.body) {
      const text = await response.text();
      if (utf8Length(text) > max) throw new Error(oversizeMessage(max));
      return text;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let received = 0;
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > max) {
        await reader.cancel().catch(() => undefined);
        throw new Error(oversizeMessage(max));
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  }
}
