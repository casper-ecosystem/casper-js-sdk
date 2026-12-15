# queryBalanceDetailsByStateRootHash

Returns detailed CSPR balance information at a specific state root hash, including locked amounts and vesting schedules.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.queryBalanceDetailsByStateRootHash(
  { mainPurseUnderPublicKey: publicKey.toHex() },
  stateRootHash
);

console.log(result.totalBalance.toString());
console.log(result.availableBalance.toString());
```

## Parameters

### purseIdentifier

* **Type:** `PurseIdentifier`

Specifies which balance to query. Exactly one field must be set:

```ts
type PurseIdentifier =
  | { mainPurseUnderPublicKey: string }
  | { mainPurseUnderAccountHash: string }
  | { mainPurseUnderEntityAddr: string }
  | { purseURef: string }
```

### stateRootHash

* **Type:** `string`

State root hash as a hex string. Obtain this from [`getStateRootHashLatest`](/casper-js-sdk/actions/state/getStateRootHashLatest).

## Return Value

`Promise<QueryBalanceDetailsResult>`

```ts
interface QueryBalanceDetailsResult {
  totalBalance: BigNumber;
  availableBalance: BigNumber;
  totalBalanceProof: string;
  holds: BalanceHold[];
}
```

## Related

* [`queryLatestBalanceDetails`](/casper-js-sdk/actions/balance/queryLatestBalanceDetails)
* [`queryBalanceDetailsByBlockHash`](/casper-js-sdk/actions/balance/queryBalanceDetailsByBlockHash)
* [`queryBalanceDetailsByBlockHeight`](/casper-js-sdk/actions/balance/queryBalanceDetailsByBlockHeight)
