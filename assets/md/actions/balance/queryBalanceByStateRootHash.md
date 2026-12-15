# queryBalanceByStateRootHash

Returns the CSPR balance of an account or purse at a specific state root hash.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.queryBalanceByStateRootHash(
  { mainPurseUnderPublicKey: publicKey.toHex() },
  stateRootHash
);

console.log(result.balance.toString()); // in motes
```

## Parameters

### purseIdentifier

* **Type:** `PurseIdentifier`

Specifies which balance to query. Exactly one field must be set:

```ts
type PurseIdentifier =
  | { mainPurseUnderPublicKey: string }     // public key hex
  | { mainPurseUnderAccountHash: string }   // 'account-hash-abc...'
  | { mainPurseUnderEntityAddr: string }    // 'entity-account-abc...'
  | { purseURef: string }                   // 'uref-abc...-007'
```

### stateRootHash

* **Type:** `string`

State root hash as a hex string. Obtain this from [`getStateRootHashLatest`](/casper-js-sdk/actions/state/getStateRootHashLatest), [`getStateRootHashByHash`](/casper-js-sdk/actions/state/getStateRootHashByHash), or [`getStateRootHashByHeight`](/casper-js-sdk/actions/state/getStateRootHashByHeight).

## Return Value

`Promise<QueryBalanceResult>`

```ts
interface QueryBalanceResult {
  balance: BigNumber; // in motes
}
```

## Related

* [`queryLatestBalance`](/casper-js-sdk/actions/balance/queryLatestBalance)
* [`queryBalanceByBlockHash`](/casper-js-sdk/actions/balance/queryBalanceByBlockHash)
* [`queryBalanceByBlockHeight`](/casper-js-sdk/actions/balance/queryBalanceByBlockHeight)
