# getTransactionFinalizedApprovalByDeployHash

Retrieves a transaction along with its finalized approvals using a legacy deploy hash - the approvals used during execution, which may differ from those originally submitted.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.getTransactionFinalizedApprovalByDeployHash(
  'abc123...'
);

console.log(result.transaction?.hash.toHex());
```

## Parameters

### deployHash

* **Type:** `string`

The deploy hash as a hex string.

## Return Value

`Promise<InfoGetTransactionResult>`

```ts
interface InfoGetTransactionResult {
  transaction?: Transaction;
  executionInfo?: ExecutionInfo;
}
```

## Related

* [`getTransactionByDeployHash`](/casper-js-sdk/actions/transactions/getTransactionByDeployHash)
* [`getTransactionFinalizedApprovalByTransactionHash`](/casper-js-sdk/actions/transactions/getTransactionFinalizedApprovalByTransactionHash)
* [`getDeployFinalizedApproval`](/casper-js-sdk/actions/transactions/getDeployFinalizedApproval)
