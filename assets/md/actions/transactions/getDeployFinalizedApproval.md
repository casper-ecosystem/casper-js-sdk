# getDeployFinalizedApproval

Retrieves a deploy along with its finalized approvals - the set of approvals used during execution, which may differ from the approvals originally submitted.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const result = await rpcClient.getDeployFinalizedApproval('abc123...');

console.log(result.deploy.hash.toHex());
```

## Parameters

### hash

* **Type:** `string`

The deploy hash as a hex string.

## Return Value

`Promise<InfoGetDeployResult>`

```ts
interface InfoGetDeployResult {
  deploy: Deploy;
  executionInfo?: ExecutionInfo;
}
```

## Related

* [`getDeploy`](/casper-js-sdk/actions/transactions/getDeploy)
* [`getTransactionFinalizedApprovalByDeployHash`](/casper-js-sdk/actions/transactions/getTransactionFinalizedApprovalByDeployHash)
