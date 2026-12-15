# getValidatorRewardByBlockHeight

Returns the reward earned by a validator at the era corresponding to a specific block height.

## Import

```ts
import { RpcClient, HttpHandler, PublicKey } from 'casper-js-sdk';
```

## Usage

```ts
const validator = PublicKey.fromHex('01a8b1...');

const result = await rpcClient.getValidatorRewardByBlockHeight(
  validator,
  1234567
);

console.log('Reward:', result.validatorReward.toString());
```

## Parameters

### validator

* **Type:** `PublicKey`

The validator's public key.

### height

* **Type:** `number`

Block height. The era is determined from this block.

## Return Value

`Promise<InfoGetRewardResult>`

```ts
interface InfoGetRewardResult {
  delegatorReward: BigNumber;
  validatorReward: BigNumber;
}
```

## Related

* [`getLatestValidatorReward`](/casper-js-sdk/actions/auction/getLatestValidatorReward)
* [`getValidatorRewardByEraID`](/casper-js-sdk/actions/auction/getValidatorRewardByEraID)
* [`getValidatorRewardByBlockHash`](/casper-js-sdk/actions/auction/getValidatorRewardByBlockHash)
