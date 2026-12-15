# getStateRootHashByHash

Returns the state root hash for a specific block, identified by its block hash.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.getStateRootHashByHash('abc123...');

console.log(result.stateRootHash.toHex());
```

## Parameters

### blockHash

* **Type:** `string`

Block hash as a hex string.

## Return Value

`Promise<ChainGetStateRootHashResult>`

```ts
interface ChainGetStateRootHashResult {
  stateRootHash: Hash;
}
```

## Related

* [`getStateRootHashLatest`](/casper-js-sdk/actions/state/getStateRootHashLatest)
* [`getStateRootHashByHeight`](/casper-js-sdk/actions/state/getStateRootHashByHeight)
* [`queryGlobalStateByStateHash`](/casper-js-sdk/actions/state/queryGlobalStateByStateHash)
