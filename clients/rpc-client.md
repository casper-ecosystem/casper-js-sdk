# RpcClient

The `RpcClient` is the primary interface for querying the Casper Network. It implements the full Casper JSON-RPC 2.0 API.

## Import

```ts
import { RpcClient, HttpHandler } from 'casper-js-sdk';
```

## Usage

```ts
const handler = new HttpHandler('http://<Node Address>:7777/rpc');
const rpcClient = new RpcClient(handler);

const status = await rpcClient.getStatus();
```

## Constructor

```ts
new RpcClient(handler: IHandler)
```

### Parameters

#### handler

* **Type:** `IHandler`

The transport to use for all requests. Typically an `HttpHandler` instance.

## Methods

### Block Actions

* [`getLatestBlock`](/casper-js-sdk/actions/block/getLatestBlock) - Get the most recent block
* [`getBlockByHash`](/casper-js-sdk/actions/block/getBlockByHash) - Get block by hash
* [`getBlockByHeight`](/casper-js-sdk/actions/block/getBlockByHeight) - Get block by height
* [`getLatestBlockTransfers`](/casper-js-sdk/actions/block/getLatestBlockTransfers) - Transfers in the latest block
* [`getBlockTransfersByHash`](/casper-js-sdk/actions/block/getBlockTransfersByHash) - Transfers in a block by hash
* [`getBlockTransfersByHeight`](/casper-js-sdk/actions/block/getBlockTransfersByHeight) - Transfers in a block by height

### Balance Actions

* [`queryLatestBalance`](/casper-js-sdk/actions/balance/queryLatestBalance) - Query latest balance by identifier
* [`queryLatestBalanceDetails`](/casper-js-sdk/actions/balance/queryLatestBalanceDetails) - Latest balance with hold breakdown
* [`getLatestBalance`](/casper-js-sdk/actions/balance/getLatestBalance) - Get latest balance (1.x format)
* [`queryBalanceByBlockHash`](/casper-js-sdk/actions/balance/queryBalanceByBlockHash) - Balance at a specific block hash
* [`queryBalanceByBlockHeight`](/casper-js-sdk/actions/balance/queryBalanceByBlockHeight) - Balance at a specific block height
* [`queryBalanceByStateRootHash`](/casper-js-sdk/actions/balance/queryBalanceByStateRootHash) - Balance at a state root hash
* [`queryBalanceDetailsByBlockHash`](/casper-js-sdk/actions/balance/queryBalanceDetailsByBlockHash) - Balance details at a block hash
* [`queryBalanceDetailsByBlockHeight`](/casper-js-sdk/actions/balance/queryBalanceDetailsByBlockHeight) - Balance details at a block height
* [`queryBalanceDetailsByStateRootHash`](/casper-js-sdk/actions/balance/queryBalanceDetailsByStateRootHash) - Balance details at a state root hash

### Transaction Actions

* [`putTransaction`](/casper-js-sdk/actions/transactions/putTransaction) - Submit a TransactionV1
* [`putDeploy`](/casper-js-sdk/actions/transactions/putDeploy) - Submit a legacy Deploy
* [`waitForTransaction`](/casper-js-sdk/actions/transactions/waitForTransaction) - Poll until a transaction is confirmed
* [`waitForDeploy`](/casper-js-sdk/actions/transactions/waitForDeploy) - Poll until a deploy is confirmed
* [`getTransactionByTransactionHash`](/casper-js-sdk/actions/transactions/getTransactionByTransactionHash) - Get transaction by hash
* [`getTransactionByDeployHash`](/casper-js-sdk/actions/transactions/getTransactionByDeployHash) - Get transaction by deploy hash
* [`getDeploy`](/casper-js-sdk/actions/transactions/getDeploy) - Get a legacy deploy by hash
* [`getDeployFinalizedApproval`](/casper-js-sdk/actions/transactions/getDeployFinalizedApproval) - Finalized approvals for a deploy
* [`getTransactionFinalizedApprovalByDeployHash`](/casper-js-sdk/actions/transactions/getTransactionFinalizedApprovalByDeployHash) - Finalized approvals by deploy hash
* [`getTransactionFinalizedApprovalByTransactionHash`](/casper-js-sdk/actions/transactions/getTransactionFinalizedApprovalByTransactionHash) - Finalized approvals by transaction hash

### Account & Entity Actions

* [`getAccountInfo`](/casper-js-sdk/actions/account/getAccountInfo) - Get account (1.x format, latest state)
* [`getAccountInfoByBlockHash`](/casper-js-sdk/actions/account/getAccountInfoByBlockHash) - Get account at a block hash
* [`getAccountInfoByBlockHeight`](/casper-js-sdk/actions/account/getAccountInfoByBlockHeight) - Get account at a block height
* [`getLatestEntity`](/casper-js-sdk/actions/account/getLatestEntity) - Get entity (2.x format, latest state)
* [`getEntityByBlockHash`](/casper-js-sdk/actions/account/getEntityByBlockHash) - Get entity at a block hash
* [`getEntityByBlockHeight`](/casper-js-sdk/actions/account/getEntityByBlockHeight) - Get entity at a block height

### Global State Actions

* [`queryLatestGlobalState`](/casper-js-sdk/actions/state/queryLatestGlobalState) - Query contract storage (latest state)
* [`queryGlobalStateByBlockHash`](/casper-js-sdk/actions/state/queryGlobalStateByBlockHash) - Query global state at a block hash
* [`queryGlobalStateByBlockHeight`](/casper-js-sdk/actions/state/queryGlobalStateByBlockHeight) - Query global state at a block height
* [`queryGlobalStateByStateHash`](/casper-js-sdk/actions/state/queryGlobalStateByStateHash) - Query global state at a state root hash
* [`getDictionaryItem`](/casper-js-sdk/actions/state/getDictionaryItem) - Read a dictionary entry
* [`getDictionaryItemByIdentifier`](/casper-js-sdk/actions/state/getDictionaryItemByIdentifier) - Read a dictionary entry by full identifier
* [`getStateRootHashLatest`](/casper-js-sdk/actions/state/getStateRootHashLatest) - Get the latest state root hash
* [`getStateRootHashByHash`](/casper-js-sdk/actions/state/getStateRootHashByHash) - Get state root hash at a block hash
* [`getStateRootHashByHeight`](/casper-js-sdk/actions/state/getStateRootHashByHeight) - Get state root hash at a block height

### Auction & Staking Actions

* [`getLatestAuctionInfo`](/casper-js-sdk/actions/auction/getLatestAuctionInfo) - Validator bids and delegations (latest)
* [`getAuctionInfoByHash`](/casper-js-sdk/actions/auction/getAuctionInfoByHash) - Auction info at a block hash
* [`getAuctionInfoByHeight`](/casper-js-sdk/actions/auction/getAuctionInfoByHeight) - Auction info at a block height
* [`getEraInfoLatest`](/casper-js-sdk/actions/auction/getEraInfoLatest) - Latest era info (1.x)
* [`getEraInfoByBlockHash`](/casper-js-sdk/actions/auction/getEraInfoByBlockHash) - Era info at a block hash
* [`getEraInfoByBlockHeight`](/casper-js-sdk/actions/auction/getEraInfoByBlockHeight) - Era info at a block height
* [`getEraSummaryLatest`](/casper-js-sdk/actions/auction/getEraSummaryLatest) - Latest era summary (2.x)
* [`getEraSummaryByHash`](/casper-js-sdk/actions/auction/getEraSummaryByHash) - Era summary at a block hash
* [`getEraSummaryByHeight`](/casper-js-sdk/actions/auction/getEraSummaryByHeight) - Era summary at a block height
* [`getValidatorChangesInfo`](/casper-js-sdk/actions/auction/getValidatorChangesInfo) - Validator status changes
* [`getLatestValidatorReward`](/casper-js-sdk/actions/auction/getLatestValidatorReward) - Latest validator reward
* [`getValidatorRewardByEraID`](/casper-js-sdk/actions/auction/getValidatorRewardByEraID) - Validator reward for an era
* [`getValidatorRewardByBlockHash`](/casper-js-sdk/actions/auction/getValidatorRewardByBlockHash) - Validator reward at a block hash
* [`getValidatorRewardByBlockHeight`](/casper-js-sdk/actions/auction/getValidatorRewardByBlockHeight) - Validator reward at a block height
* [`getLatestDelegatorReward`](/casper-js-sdk/actions/auction/getLatestDelegatorReward) - Latest delegator reward
* [`getDelegatorRewardByEraID`](/casper-js-sdk/actions/auction/getDelegatorRewardByEraID) - Delegator reward for an era
* [`getDelegatorRewardByBlockHash`](/casper-js-sdk/actions/auction/getDelegatorRewardByBlockHash) - Delegator reward at a block hash
* [`getDelegatorRewardByBlockHeight`](/casper-js-sdk/actions/auction/getDelegatorRewardByBlockHeight) - Delegator reward at a block height

### Node Actions

* [`getStatus`](/casper-js-sdk/actions/node/getStatus) - Node status and version
* [`getPeers`](/casper-js-sdk/actions/node/getPeers) - Connected peers
* [`getChainspec`](/casper-js-sdk/actions/node/getChainspec) - Chainspec configuration

## Raw RPC Access

```ts
const response = await rpcClient.processCall({
  id: 1,
  jsonrpc: '2.0',
  method: 'chain_get_block',
  params: { block_identifier: { Height: 1000000 } },
});
```
