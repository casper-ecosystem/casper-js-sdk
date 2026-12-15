# queryGlobalStateByBlockHeight

Queries a value from global state at a specific block height.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.queryGlobalStateByBlockHeight(
  1234567,
  'hash-contract-abc...',
  ['total_supply']
);

const clValue = CLValueParser.fromJSON(result.storedValue.clValue);
```

## Parameters

### blockHeight

* **Type:** `number`

The block height to query at.

### key

* **Type:** `string`

The global state key to query. Formats:

* `hash-{hex}` - contract or package hash
* `account-hash-{hex}` - account
* `uref-{hex}-{octal}` - URef

### path

* **Type:** `string[]`

Storage path to traverse from the key. Use `[]` for the root value.

## Return Value

`Promise<QueryGlobalStateResult>`

```ts
interface QueryGlobalStateResult {
  storedValue: StoredValue;
  blockHeader: BlockHeader;
}
```

## Related

* [`queryLatestGlobalState`](/casper-js-sdk/actions/state/queryLatestGlobalState)
* [`queryGlobalStateByBlockHash`](/casper-js-sdk/actions/state/queryGlobalStateByBlockHash)
* [`queryGlobalStateByStateHash`](/casper-js-sdk/actions/state/queryGlobalStateByStateHash)
