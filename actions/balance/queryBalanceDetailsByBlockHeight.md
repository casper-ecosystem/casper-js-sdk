# queryBalanceDetailsByBlockHeight

Returns detailed CSPR balance information at a specific block height, including locked amounts and vesting schedules.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.queryBalanceDetailsByBlockHeight(
  { mainPurseUnderPublicKey: publicKey.toHex() },
  1234567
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

### height

* **Type:** `number`

The block height to query at.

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
* [`queryBalanceDetailsByStateRootHash`](/casper-js-sdk/actions/balance/queryBalanceDetailsByStateRootHash)
