# getEraSummaryByHash

Returns the era summary for a specific block, identified by block hash.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.getEraSummaryByHash('abc123...');

console.log('Era ID:', result.eraSummary.eraId);
```

## Parameters

### blockHash

* **Type:** `string`

Block hash as a hex string.

## Return Value

`Promise<ChainGetEraSummaryResult>`

```ts
interface ChainGetEraSummaryResult {
  eraSummary: EraSummary;
}
```

## Related

* [`getEraSummaryLatest`](/casper-js-sdk/actions/auction/getEraSummaryLatest)
* [`getEraSummaryByHeight`](/casper-js-sdk/actions/auction/getEraSummaryByHeight)
* [`getEraInfoByBlockHash`](/casper-js-sdk/actions/auction/getEraInfoByBlockHash)
