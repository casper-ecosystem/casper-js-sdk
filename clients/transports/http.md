# HTTP Transport

`HttpHandler` is the HTTP transport for `RpcClient` and `SpeculativeClient`. It sends JSON-RPC 2.0 requests using axios.

## Import

```ts
import { HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const handler = new HttpHandler('http://<Node Address>:7777/rpc');
```

## Constructor

```ts
new HttpHandler(endpoint: string, client?: 'axios' | 'fetch')
```

### Parameters

#### endpoint

* **Type:** `string`

The full RPC endpoint URL including path (and port, for a self-hosted node). Example: `https://node.mainnet.casper.network/rpc`

#### client

* **Type:** `'axios' | 'fetch'` (optional, default `'axios'`)

The underlying HTTP client to use.

## Methods

### setCustomHeaders

Sets custom HTTP headers (for example an `Authorization` token) to include with every request to the endpoint's origin. With custom headers set, `HttpHandler` follows 307/308 redirects itself and sends the headers only while the target keeps the endpoint's origin (scheme, host and port); any other redirect status rejects with an `HttpError`. Browsers hide redirect targets from a manual follow, so there every redirect rejects under the default; `setRedirectPolicy('platform')` lets the platform follow redirects and forward the headers to whatever origin they lead to.

```ts
handler.setCustomHeaders(headers: Record<string, string>): void
```

### setRedirectPolicy

Chooses how redirects are handled when custom headers are set. `'same-origin'` (default) follows 307/308 itself and sends the headers only to the endpoint's origin. `'platform'` lets the platform follow every redirect and forward the headers wherever it leads.

```ts
handler.setRedirectPolicy(policy: 'same-origin' | 'platform'): void
```

Throws `TypeError` for any other value.

### setRequestTimeout

Sets the timeout in milliseconds for the whole exchange, including redirects and reading the body. Default: `300000` (300 seconds). `setRequestTimeout(0)` turns the timeout off.

```ts
handler.setRequestTimeout(ms: number): void
```

Throws `RangeError` unless `ms` is `0` or an integer from 1 to 2147483647.

### setMaxResponseSize

Sets the largest accepted response body in bytes. Default: `67108864` (64 MiB). A larger body rejects the call. On platforms without response body streams (React Native), a body without `Content-Length` is checked only after it has been read in full.

```ts
handler.setMaxResponseSize(bytes: number): void
```

Throws `RangeError` unless `bytes` is a positive safe integer.

### setReferrer

Sets the HTTP `Referer` header for every request.

```ts
handler.setReferrer(url: string): void
```

## Examples

### Basic usage

```ts
const handler = new HttpHandler('http://node:7777/rpc');
```

### Using fetch instead of axios

```ts
const handler = new HttpHandler('http://node:7777/rpc', 'fetch');
```

### Custom headers

```ts
const handler = new HttpHandler('http://node:7777/rpc');
handler.setCustomHeaders({
  'Authorization': 'Bearer my-token',
  'X-Request-Source': 'my-app',
});
```
