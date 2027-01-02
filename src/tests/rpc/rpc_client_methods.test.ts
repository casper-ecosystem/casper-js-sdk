import { expect, vi } from 'vitest';
import { TypedJSON } from 'typedjson';
import sinon from 'sinon';

import { RpcClient } from '../../rpc/rpc_client';
import { HttpHandler } from '../../rpc/http_handler';
import { IHandler } from '../../rpc/client';
import {
  InfoGetDeployResult,
  InfoGetDeployResultV1Compatible,
  InfoGetStatusResult,
  RpcResponse,
  StateGetEntityResult
} from '../../rpc/response';
import {
  AccountIdentifier,
  EntityIdentifier,
  Method,
  ParamBlockIdentifier,
  ParamDictionaryIdentifier,
  PurseIdentifier,
  RpcRequest
} from '../../rpc/request';
import {
  Deploy,
  EntityAddr,
  KeyAlgorithm,
  NativeTransferBuilder,
  PrefixName,
  PrivateKey,
  TransactionV1,
  URef,
  UrefAccess
} from '../../types';
import {
  auctionStateV2Json,
  getStatusJson,
  getBlockByHashJson,
  infoGetDeployJson,
  mainnetBlock500001TransfersBody,
  nonCanonicalDeploysJson,
  stateGetAccountInfoJson,
  testnetNonAsciiDeploysJson
} from '../data';

// Filler for any field typed `Hash` where only the round-trip matters.
const HASH_HEX = '11'.repeat(32);
const HASH_HEX_2 = '22'.repeat(32);
// Hash of the recorded `infoGetDeployJson` deploy; the getters reject any other.
const DEPLOY_HASH = infoGetDeployJson.deploy.hash;

const senderKey = PrivateKey.generate(KeyAlgorithm.ED25519);
const PK = senderKey.publicKey;
const PK_ACCOUNT_HASH = PK.accountHash();
const PK_ENTITY_ADDR = new EntityAddr(undefined, PK_ACCOUNT_HASH);
const PK_UREF = new URef(new Uint8Array(32).fill(7), UrefAccess.ReadWrite);

// Built from the prefix constant, not `PK_ACCOUNT_HASH.toJSON()`: asserting a
// param against the call that produced it passes whatever the serializer emits.
const PK_ACCOUNT_HASH_JSON = PrefixName.Account + PK_ACCOUNT_HASH.toHex();

/** Marks a mocked RPC method as failing, so the handler returns an RPC error response instead of a result. */
class RpcFailure {
  constructor(
    public code: number,
    public message: string
  ) {}
}
const methodNotFound = (message = 'Method not found'): RpcFailure =>
  new RpcFailure(-32601, message);

const stateRootHashResult = {
  api_version: '2.0.0',
  state_root_hash: HASH_HEX
};

// Several client methods fetch the latest state root hash internally when none
// is supplied, so every handler answers it whether or not the test needs it.
const baseResults: Partial<Record<Method, unknown>> = {
  [Method.GetStateRootHash]: stateRootHashResult
};

function createHandler(resultsByMethod: Partial<Record<Method, unknown>>): {
  handler: IHandler;
  requests: RpcRequest[];
} {
  const requests: RpcRequest[] = [];
  const handler: IHandler = {
    processCall: vi.fn(async (request: RpcRequest) => {
      requests.push(request);

      if (!(request.method in resultsByMethod)) {
        throw new Error(
          `test bug: mock handler has no response configured for ${request.method}`
        );
      }

      const value = resultsByMethod[request.method];
      if (value instanceof RpcFailure) {
        return {
          version: '2.0',
          id: request.id,
          result: undefined,
          error: { code: value.code, message: value.message }
        } as unknown as RpcResponse;
      }

      return {
        version: '2.0',
        id: request.id,
        result: value
      } as unknown as RpcResponse;
    })
  };
  return { handler, requests };
}

interface MethodCase {
  name: string;
  invoke: (client: RpcClient) => Promise<unknown>;
  expectedMethod: Method;
  results: Partial<Record<Method, unknown>>;
  checkParams?: (params: any) => void;
  checkResult: (result: any) => void;
}

const auctionStateV1Result = (blockHeight: number) => ({
  api_version: '2.0.0',
  auction_state: {
    bids: [],
    block_height: blockHeight,
    era_validators: [],
    state_root_hash: HASH_HEX
  }
});

const auctionStateV2Result = (blockHeight: number) => ({
  api_version: '2.0.0',
  auction_state: {
    bids: [],
    block_height: blockHeight,
    era_validators: [],
    state_root_hash: HASH_HEX
  }
});

const eraSummaryResult = {
  api_version: '2.0.0',
  era_summary: {
    block_hash: HASH_HEX,
    era_id: 7,
    stored_value: {},
    state_root_hash: HASH_HEX_2,
    merkle_proof: 'proof'
  }
};

const rewardResult = {
  api_version: '2.0.0',
  delegation_rate: 10,
  era_id: 5,
  reward_amount: '100',
  switch_block_hash: HASH_HEX
};

const cases: MethodCase[] = [
  // --- deploys / transactions ---------------------------------------------
  {
    name: 'getDeploy',
    invoke: c => c.getDeploy(DEPLOY_HASH),
    expectedMethod: Method.GetDeploy,
    results: { [Method.GetDeploy]: infoGetDeployJson },
    checkParams: params => {
      expect(params.deploy_hash).to.equal(DEPLOY_HASH);
      expect(params.finalized_approvals).to.be.undefined;
    },
    checkResult: result => {
      expect(result.deploy.hash.toHex()).to.equal(
        infoGetDeployJson.deploy.hash
      );
    }
  },
  {
    name: 'getDeployFinalizedApproval',
    invoke: c => c.getDeployFinalizedApproval(DEPLOY_HASH),
    expectedMethod: Method.GetDeploy,
    results: { [Method.GetDeploy]: infoGetDeployJson },
    checkParams: params => {
      expect(params.deploy_hash).to.equal(DEPLOY_HASH);
      expect(params.finalized_approvals).to.be.true;
    },
    checkResult: result => {
      expect(result.deploy.hash.toHex()).to.equal(
        infoGetDeployJson.deploy.hash
      );
    }
  },
  {
    name: 'getTransactionByTransactionHash',
    invoke: c => c.getTransactionByTransactionHash(DEPLOY_HASH),
    expectedMethod: Method.GetTransaction,
    results: { [Method.GetTransaction]: infoGetDeployJson },
    checkParams: params => {
      expect(params.transaction_hash).to.deep.equal({ Version1: DEPLOY_HASH });
    },
    checkResult: result => {
      expect(result.transaction.hash.toHex()).to.equal(
        infoGetDeployJson.deploy.hash
      );
    }
  },
  {
    name: 'getTransactionByDeployHash',
    invoke: c => c.getTransactionByDeployHash(DEPLOY_HASH),
    expectedMethod: Method.GetTransaction,
    results: { [Method.GetTransaction]: infoGetDeployJson },
    checkParams: params => {
      expect(params.transaction_hash).to.deep.equal({ Deploy: DEPLOY_HASH });
    },
    checkResult: result => {
      expect(result.transaction.hash.toHex()).to.equal(
        infoGetDeployJson.deploy.hash
      );
    }
  },
  {
    name: 'getTransactionFinalizedApprovalByTransactionHash',
    invoke: c =>
      c.getTransactionFinalizedApprovalByTransactionHash(DEPLOY_HASH),
    expectedMethod: Method.GetTransaction,
    results: { [Method.GetTransaction]: infoGetDeployJson },
    checkParams: params => {
      expect(params.transaction_hash).to.deep.equal({ Version1: DEPLOY_HASH });
      expect(params.finalized_approvals).to.be.true;
    },
    checkResult: result => {
      expect(result.transaction.hash.toHex()).to.equal(
        infoGetDeployJson.deploy.hash
      );
    }
  },
  {
    name: 'getTransactionFinalizedApprovalByDeployHash',
    invoke: c => c.getTransactionFinalizedApprovalByDeployHash(DEPLOY_HASH),
    expectedMethod: Method.GetTransaction,
    results: { [Method.GetTransaction]: infoGetDeployJson },
    checkParams: params => {
      expect(params.transaction_hash).to.deep.equal({ Deploy: DEPLOY_HASH });
      expect(params.finalized_approvals).to.be.true;
    },
    checkResult: result => {
      expect(result.transaction.hash.toHex()).to.equal(
        infoGetDeployJson.deploy.hash
      );
    }
  },

  // --- deprecated state_get_item / global state query ---------------------
  {
    name: 'getStateItem',
    // Deprecated but still shipped — kept honest until it is removed.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    invoke: c => c.getStateItem(HASH_HEX_2, 'some-key', ['a', 'b']),
    expectedMethod: Method.GetStateItem,
    results: {
      [Method.GetStateItem]: { stored_value: {}, merkle_proof: 'proof' }
    },
    checkParams: params => {
      expect(params.state_root_hash).to.equal(HASH_HEX_2);
      expect(params.key).to.equal('some-key');
      expect(params.path).to.deep.equal(['a', 'b']);
    },
    checkResult: result => {
      expect(result.merkleProof).to.equal('proof');
    }
  },
  {
    name: 'queryLatestGlobalState',
    invoke: c => c.queryLatestGlobalState('some-key', []),
    expectedMethod: Method.QueryGlobalState,
    results: {
      [Method.QueryGlobalState]: {
        api_version: '2.0.0',
        stored_value: {},
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.key).to.equal('some-key');
      expect(params.state_identifier).to.be.undefined;
    },
    checkResult: result => expect(result.merkleProof).to.equal('proof')
  },
  // typedjson serializes a nested member only when it is a real instance of the
  // declared class; a plain object literal drops the state identifier entirely.
  {
    name: 'queryGlobalStateByBlockHash',
    invoke: c => c.queryGlobalStateByBlockHash(HASH_HEX, 'some-key', []),
    expectedMethod: Method.QueryGlobalState,
    results: {
      [Method.QueryGlobalState]: {
        api_version: '2.0.0',
        stored_value: {},
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.state_identifier).to.deep.equal({ BlockHash: HASH_HEX });
    },
    checkResult: result => expect(result.merkleProof).to.equal('proof')
  },
  {
    name: 'queryGlobalStateByBlockHeight',
    invoke: c => c.queryGlobalStateByBlockHeight(42, 'some-key', []),
    expectedMethod: Method.QueryGlobalState,
    results: {
      [Method.QueryGlobalState]: {
        api_version: '2.0.0',
        stored_value: {},
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.state_identifier).to.deep.equal({ BlockHeight: 42 });
    },
    checkResult: result => expect(result.merkleProof).to.equal('proof')
  },
  {
    name: 'queryGlobalStateByStateHash',
    invoke: c => c.queryGlobalStateByStateHash(HASH_HEX_2, 'some-key', []),
    expectedMethod: Method.QueryGlobalState,
    results: {
      [Method.QueryGlobalState]: {
        api_version: '2.0.0',
        stored_value: {},
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.state_identifier).to.deep.equal({
        StateRootHash: HASH_HEX_2
      });
    },
    checkResult: result => expect(result.merkleProof).to.equal('proof')
  },

  // --- accounts -------------------------------------------------------------
  {
    name: 'getAccountInfoByBlockHash',
    invoke: c => c.getAccountInfoByBlockHash(HASH_HEX, PK),
    expectedMethod: Method.GetStateAccount,
    results: { [Method.GetStateAccount]: stateGetAccountInfoJson },
    checkParams: params => {
      expect(params.account_identifier).to.equal(PK.toHex());
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX });
    },
    checkResult: result =>
      expect(result.account.accountHash.toPrefixedString()).to.equal(
        stateGetAccountInfoJson.account.account_hash
      )
  },
  {
    name: 'getAccountInfoByBlockHeight',
    invoke: c => c.getAccountInfoByBlockHeight(42, PK),
    expectedMethod: Method.GetStateAccount,
    results: { [Method.GetStateAccount]: stateGetAccountInfoJson },
    checkParams: params => {
      expect(params.account_identifier).to.equal(PK.toHex());
      expect(params.block_identifier).to.deep.equal({ Height: 42 });
    },
    checkResult: result =>
      expect(result.account.accountHash.toPrefixedString()).to.equal(
        stateGetAccountInfoJson.account.account_hash
      )
  },
  {
    name: 'getAccountInfo (account hash identifier, no block identifier)',
    invoke: c => c.getAccountInfo(null, new AccountIdentifier(PK_ACCOUNT_HASH)),
    expectedMethod: Method.GetStateAccount,
    results: { [Method.GetStateAccount]: stateGetAccountInfoJson },
    checkParams: params => {
      expect(params.account_identifier).to.equal(PK_ACCOUNT_HASH_JSON);
      expect(params.block_identifier).to.be.undefined;
    },
    checkResult: result =>
      expect(result.account.accountHash.toPrefixedString()).to.equal(
        stateGetAccountInfoJson.account.account_hash
      )
  },
  {
    name: 'getAccountInfo (public key identifier, explicit block identifier)',
    invoke: c =>
      c.getAccountInfo(
        ParamBlockIdentifier.byHeight(9),
        new AccountIdentifier(undefined, PK)
      ),
    expectedMethod: Method.GetStateAccount,
    results: { [Method.GetStateAccount]: stateGetAccountInfoJson },
    checkParams: params => {
      expect(params.account_identifier).to.equal(PK.toHex());
      expect(params.block_identifier).to.deep.equal({ Height: 9 });
    },
    checkResult: result =>
      expect(result.account.accountHash.toPrefixedString()).to.equal(
        stateGetAccountInfoJson.account.account_hash
      )
  },

  // --- addressable entities --------------------------------------------------
  {
    name: 'getLatestEntity',
    invoke: c => c.getLatestEntity(EntityIdentifier.fromPublicKey(PK)),
    expectedMethod: Method.GetStateEntity,
    results: {
      [Method.GetStateEntity]: {
        api_version: '2.0.0',
        entity: { LegacyAccount: stateGetAccountInfoJson.account },
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.entity_identifier).to.deep.equal({ PublicKey: PK.toHex() });
      expect(params.block_identifier).to.be.undefined;
    },
    checkResult: result =>
      expect(
        result.entity.legacyAccount.accountHash.toPrefixedString()
      ).to.equal(stateGetAccountInfoJson.account.account_hash)
  },
  {
    name: 'getEntityByBlockHash',
    invoke: c =>
      c.getEntityByBlockHash(
        EntityIdentifier.fromAccountHash(PK_ACCOUNT_HASH),
        HASH_HEX
      ),
    expectedMethod: Method.GetStateEntity,
    results: {
      [Method.GetStateEntity]: {
        api_version: '2.0.0',
        entity: { LegacyAccount: stateGetAccountInfoJson.account },
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.entity_identifier).to.deep.equal({
        AccountHash: PK_ACCOUNT_HASH_JSON
      });
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX });
    },
    checkResult: result =>
      expect(
        result.entity.legacyAccount.accountHash.toPrefixedString()
      ).to.equal(stateGetAccountInfoJson.account.account_hash)
  },
  {
    name: 'getEntityByBlockHeight',
    invoke: c =>
      c.getEntityByBlockHeight(
        EntityIdentifier.fromEntityAddr(PK_ENTITY_ADDR),
        42
      ),
    expectedMethod: Method.GetStateEntity,
    results: {
      [Method.GetStateEntity]: {
        api_version: '2.0.0',
        entity: { LegacyAccount: stateGetAccountInfoJson.account },
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.entity_identifier).to.deep.equal({
        EntityAddr: PK_ENTITY_ADDR.toPrefixedString()
      });
      expect(params.block_identifier).to.deep.equal({ Height: 42 });
    },
    checkResult: result =>
      expect(
        result.entity.legacyAccount.accountHash.toPrefixedString()
      ).to.equal(stateGetAccountInfoJson.account.account_hash)
  },

  // --- blocks -----------------------------------------------------------------
  {
    name: 'getLatestBlock',
    invoke: c => c.getLatestBlock(),
    expectedMethod: Method.GetBlock,
    results: { [Method.GetBlock]: getBlockByHashJson.result },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => {
      expect(result.block.hash.toHex()).to.equal(
        getBlockByHashJson.result.block_with_signatures.block.Version2.hash
      );
      expect(result.block.height).to.equal(
        getBlockByHashJson.result.block_with_signatures.block.Version2.header
          .height
      );
    }
  },
  {
    name: 'getBlockByHash',
    invoke: c =>
      c.getBlockByHash(
        getBlockByHashJson.result.block_with_signatures.block.Version2.hash
      ),
    expectedMethod: Method.GetBlock,
    results: { [Method.GetBlock]: getBlockByHashJson.result },
    checkParams: params => {
      expect(params.block_identifier).to.deep.equal({
        Hash: getBlockByHashJson.result.block_with_signatures.block.Version2
          .hash
      });
    },
    checkResult: result => {
      expect(result.block.hash.toHex()).to.equal(
        getBlockByHashJson.result.block_with_signatures.block.Version2.hash
      );
    }
  },
  {
    name: 'getBlockByHeight',
    invoke: c => c.getBlockByHeight(3444515),
    expectedMethod: Method.GetBlock,
    results: { [Method.GetBlock]: getBlockByHashJson.result },
    checkParams: params => {
      expect(params.block_identifier).to.deep.equal({ Height: 3444515 });
    },
    checkResult: result => {
      expect(result.block.height).to.equal(3444515);
    }
  },
  {
    name: 'getLatestBlockTransfers',
    invoke: c => c.getLatestBlockTransfers(),
    expectedMethod: Method.GetBlockTransfers,
    results: {
      [Method.GetBlockTransfers]: {
        api_version: '2.0.0',
        block_hash: HASH_HEX,
        transfers: []
      }
    },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => {
      expect(result.blockHash).to.equal(HASH_HEX);
      expect(result.transfers).to.deep.equal([]);
    }
  },
  {
    name: 'getBlockTransfersByHash',
    invoke: c => c.getBlockTransfersByHash(HASH_HEX),
    expectedMethod: Method.GetBlockTransfers,
    results: {
      [Method.GetBlockTransfers]: {
        api_version: '2.0.0',
        block_hash: HASH_HEX,
        transfers: []
      }
    },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX }),
    checkResult: result => expect(result.blockHash).to.equal(HASH_HEX)
  },
  {
    name: 'getBlockTransfersByHeight',
    invoke: c => c.getBlockTransfersByHeight(42),
    expectedMethod: Method.GetBlockTransfers,
    results: {
      [Method.GetBlockTransfers]: {
        api_version: '2.0.0',
        block_hash: HASH_HEX,
        transfers: []
      }
    },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Height: 42 }),
    checkResult: result => expect(result.blockHash).to.equal(HASH_HEX)
  },

  // --- era summary / era info --------------------------------------------------
  {
    name: 'getEraSummaryLatest',
    invoke: c => c.getEraSummaryLatest(),
    expectedMethod: Method.GetEraSummary,
    results: { [Method.GetEraSummary]: eraSummaryResult },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => expect(result.eraSummary.eraID).to.equal(7)
  },
  {
    name: 'getEraSummaryByHash',
    invoke: c => c.getEraSummaryByHash(HASH_HEX),
    expectedMethod: Method.GetEraSummary,
    results: { [Method.GetEraSummary]: eraSummaryResult },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX }),
    checkResult: result => expect(result.eraSummary.eraID).to.equal(7)
  },
  {
    name: 'getEraSummaryByHeight',
    invoke: c => c.getEraSummaryByHeight(42),
    expectedMethod: Method.GetEraSummary,
    results: { [Method.GetEraSummary]: eraSummaryResult },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Height: 42 }),
    checkResult: result => expect(result.eraSummary.eraID).to.equal(7)
  },
  {
    name: 'getEraInfoLatest',
    invoke: c => c.getEraInfoLatest(),
    expectedMethod: Method.GetEraInfo,
    results: { [Method.GetEraInfo]: eraSummaryResult },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => expect(result.eraSummary.eraID).to.equal(7)
  },
  {
    name: 'getEraInfoByBlockHeight',
    invoke: c => c.getEraInfoByBlockHeight(42),
    expectedMethod: Method.GetEraInfo,
    results: { [Method.GetEraInfo]: eraSummaryResult },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Height: 42 }),
    checkResult: result => expect(result.eraSummary.eraID).to.equal(7)
  },
  {
    name: 'getEraInfoByBlockHash',
    invoke: c => c.getEraInfoByBlockHash(HASH_HEX),
    expectedMethod: Method.GetEraInfo,
    results: { [Method.GetEraInfo]: eraSummaryResult },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX }),
    checkResult: result => expect(result.eraSummary.eraID).to.equal(7)
  },

  // --- state root hash ----------------------------------------------------------
  {
    name: 'getStateRootHashLatest',
    invoke: c => c.getStateRootHashLatest(),
    expectedMethod: Method.GetStateRootHash,
    results: { [Method.GetStateRootHash]: stateRootHashResult },
    checkParams: params => expect(params).to.be.null,
    checkResult: result =>
      expect(result.stateRootHash.toHex()).to.equal(HASH_HEX)
  },
  {
    name: 'getStateRootHashByHash',
    invoke: c => c.getStateRootHashByHash(HASH_HEX),
    expectedMethod: Method.GetStateRootHash,
    results: { [Method.GetStateRootHash]: stateRootHashResult },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX }),
    checkResult: result =>
      expect(result.stateRootHash.toHex()).to.equal(HASH_HEX)
  },
  {
    name: 'getStateRootHashByHeight',
    invoke: c => c.getStateRootHashByHeight(42),
    expectedMethod: Method.GetStateRootHash,
    results: { [Method.GetStateRootHash]: stateRootHashResult },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Height: 42 }),
    checkResult: result =>
      expect(result.stateRootHash.toHex()).to.equal(HASH_HEX)
  },

  // --- misc info -------------------------------------------------------------------
  {
    name: 'getValidatorChangesInfo',
    invoke: c => c.getValidatorChangesInfo(),
    expectedMethod: Method.GetValidatorChanges,
    results: {
      [Method.GetValidatorChanges]: { api_version: '2.0.0', changes: [] }
    },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => expect(result.changes).to.deep.equal([])
  },
  {
    name: 'getStatus',
    invoke: c => c.getStatus(),
    expectedMethod: Method.GetStatus,
    results: { [Method.GetStatus]: getStatusJson.result },
    checkParams: params => expect(params).to.be.null,
    checkResult: result =>
      expect(result.chainSpecName).to.equal(getStatusJson.result.chainspec_name)
  },
  {
    name: 'getPeers',
    invoke: c => c.getPeers(),
    expectedMethod: Method.GetPeers,
    results: {
      [Method.GetPeers]: {
        api_version: '2.0.0',
        peers: [{ node_id: 'peer-1', address: '1.2.3.4:35000' }]
      }
    },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => {
      expect(result.peers).to.have.lengthOf(1);
      expect(result.peers[0].nodeId).to.equal('peer-1');
    }
  },
  {
    name: 'getChainspec',
    invoke: c => c.getChainspec(),
    expectedMethod: Method.InfoGetChainspec,
    results: {
      [Method.InfoGetChainspec]: {
        api_version: '2.0.0',
        chainspec_bytes: { chainspec_bytes: 'AA==' }
      }
    },
    checkParams: params => expect(params).to.be.null,
    checkResult: result =>
      expect(result.chainspecBytes.chainspecBytes).to.equal('AA==')
  },

  // --- balances --------------------------------------------------------------------
  {
    name: 'queryLatestBalance',
    invoke: c => c.queryLatestBalance(PurseIdentifier.fromPublicKey(PK)),
    expectedMethod: Method.QueryBalance,
    results: {
      [Method.QueryBalance]: { api_version: '2.0.0', balance: '500' }
    },
    checkParams: params => {
      expect(params.purse_identifier).to.deep.equal({
        main_purse_under_public_key: PK.toHex()
      });
      expect(params.state_identifier).to.be.undefined;
    },
    checkResult: result => expect(result.balance.toString()).to.equal('500')
  },
  {
    name: 'queryBalanceByBlockHeight',
    invoke: c =>
      c.queryBalanceByBlockHeight(PurseIdentifier.fromPublicKey(PK), 42),
    expectedMethod: Method.QueryBalance,
    results: {
      [Method.QueryBalance]: { api_version: '2.0.0', balance: '500' }
    },
    checkParams: params =>
      expect(params.state_identifier).to.deep.equal({ BlockHeight: 42 }),
    checkResult: result => expect(result.balance.toString()).to.equal('500')
  },
  {
    name: 'queryBalanceByBlockHash',
    invoke: c =>
      c.queryBalanceByBlockHash(PurseIdentifier.fromPublicKey(PK), HASH_HEX),
    expectedMethod: Method.QueryBalance,
    results: {
      [Method.QueryBalance]: { api_version: '2.0.0', balance: '500' }
    },
    checkParams: params =>
      expect(params.state_identifier).to.deep.equal({ BlockHash: HASH_HEX }),
    checkResult: result => expect(result.balance.toString()).to.equal('500')
  },
  {
    name: 'queryBalanceByStateRootHash',
    invoke: c =>
      c.queryBalanceByStateRootHash(
        PurseIdentifier.fromPublicKey(PK),
        HASH_HEX_2
      ),
    expectedMethod: Method.QueryBalance,
    results: {
      [Method.QueryBalance]: { api_version: '2.0.0', balance: '500' }
    },
    checkParams: params =>
      expect(params.state_identifier).to.deep.equal({
        StateRootHash: HASH_HEX_2
      }),
    checkResult: result => expect(result.balance.toString()).to.equal('500')
  },
  {
    name: 'queryLatestBalanceDetails',
    invoke: c => c.queryLatestBalanceDetails(PurseIdentifier.fromPublicKey(PK)),
    expectedMethod: Method.QueryBalanceDetails,
    results: {
      [Method.QueryBalanceDetails]: {
        api_version: '2.0.0',
        total_balance: '1000',
        available_balance: '900',
        total_balance_proof: 'proof',
        holds: []
      }
    },
    checkParams: params => expect(params.state_identifier).to.be.undefined,
    checkResult: result => {
      expect(result.totalBalance.toString()).to.equal('1000');
      expect(result.availableBalance.toString()).to.equal('900');
    }
  },
  {
    name: 'queryBalanceDetailsByBlockHeight',
    invoke: c =>
      c.queryBalanceDetailsByBlockHeight(PurseIdentifier.fromPublicKey(PK), 42),
    expectedMethod: Method.QueryBalanceDetails,
    results: {
      [Method.QueryBalanceDetails]: {
        api_version: '2.0.0',
        total_balance: '1000',
        available_balance: '900',
        total_balance_proof: 'proof',
        holds: []
      }
    },
    checkParams: params =>
      expect(params.state_identifier).to.deep.equal({ BlockHeight: 42 }),
    checkResult: result =>
      expect(result.totalBalance.toString()).to.equal('1000')
  },
  {
    name: 'queryBalanceDetailsByBlockHash',
    invoke: c =>
      c.queryBalanceDetailsByBlockHash(
        PurseIdentifier.fromPublicKey(PK),
        HASH_HEX
      ),
    expectedMethod: Method.QueryBalanceDetails,
    results: {
      [Method.QueryBalanceDetails]: {
        api_version: '2.0.0',
        total_balance: '1000',
        available_balance: '900',
        total_balance_proof: 'proof',
        holds: []
      }
    },
    checkParams: params =>
      expect(params.state_identifier).to.deep.equal({ BlockHash: HASH_HEX }),
    checkResult: result =>
      expect(result.totalBalance.toString()).to.equal('1000')
  },
  {
    name: 'queryBalanceDetailsByStateRootHash',
    invoke: c =>
      c.queryBalanceDetailsByStateRootHash(
        PurseIdentifier.fromPublicKey(PK),
        HASH_HEX_2
      ),
    expectedMethod: Method.QueryBalanceDetails,
    results: {
      [Method.QueryBalanceDetails]: {
        api_version: '2.0.0',
        total_balance: '1000',
        available_balance: '900',
        total_balance_proof: 'proof',
        holds: []
      }
    },
    checkParams: params =>
      expect(params.state_identifier).to.deep.equal({
        StateRootHash: HASH_HEX_2
      }),
    checkResult: result =>
      expect(result.totalBalance.toString()).to.equal('1000')
  },
  {
    name: 'getLatestBalance (chains through getStateRootHashLatest)',
    invoke: c => c.getLatestBalance(PK_UREF.toPrefixedString()),
    expectedMethod: Method.GetStateBalance,
    results: {
      [Method.GetStateBalance]: { api_version: '2.0.0', balance_value: '777' }
    },
    checkParams: params => {
      expect(params.state_root_hash).to.equal(HASH_HEX);
      expect(params.purse_uref).to.equal(PK_UREF.toPrefixedString());
    },
    checkResult: result =>
      expect(result.balanceValue.toString()).to.equal('777')
  },
  {
    name: 'getBalanceByStateRootHash',
    invoke: c =>
      c.getBalanceByStateRootHash(PK_UREF.toPrefixedString(), HASH_HEX_2),
    expectedMethod: Method.GetStateBalance,
    results: {
      [Method.GetStateBalance]: { api_version: '2.0.0', balance_value: '777' }
    },
    checkParams: params => {
      expect(params.state_root_hash).to.equal(HASH_HEX_2);
    },
    checkResult: result =>
      expect(result.balanceValue.toString()).to.equal('777')
  },

  // --- dictionary items --------------------------------------------------------------
  {
    name: 'getDictionaryItem',
    invoke: c =>
      c.getDictionaryItem(HASH_HEX_2, PK_UREF.toPrefixedString(), 'item-key'),
    expectedMethod: Method.GetDictionaryItem,
    results: {
      [Method.GetDictionaryItem]: {
        api_version: '2.0.0',
        dictionary_key: 'resolved-key',
        stored_value: {},
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.state_root_hash).to.equal(HASH_HEX_2);
      expect(params.dictionary_identifier).to.deep.equal({
        URef: {
          dictionary_item_key: 'item-key',
          seed_uref: PK_UREF.toPrefixedString()
        }
      });
    },
    checkResult: result => expect(result.dictionaryKey).to.equal('resolved-key')
  },
  {
    name: 'getDictionaryItemByIdentifier',
    invoke: c =>
      c.getDictionaryItemByIdentifier(
        HASH_HEX_2,
        new ParamDictionaryIdentifier(
          undefined,
          undefined,
          undefined,
          'dict-addr'
        )
      ),
    expectedMethod: Method.GetDictionaryItem,
    results: {
      [Method.GetDictionaryItem]: {
        api_version: '2.0.0',
        dictionary_key: 'resolved-key',
        stored_value: {},
        merkle_proof: 'proof'
      }
    },
    checkParams: params => {
      expect(params.dictionary_identifier).to.deep.equal({
        Dictionary: 'dict-addr'
      });
    },
    checkResult: result => expect(result.dictionaryKey).to.equal('resolved-key')
  },

  // --- rewards -----------------------------------------------------------------------
  {
    name: 'getLatestValidatorReward',
    invoke: c => c.getLatestValidatorReward(PK),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params => {
      expect(params.validator).to.equal(PK.toHex());
      expect(params.delegator).to.be.undefined;
      expect(params.era_identifier).to.be.undefined;
    },
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getValidatorRewardByEraID',
    invoke: c => c.getValidatorRewardByEraID(PK, 9),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params =>
      expect(params.era_identifier).to.deep.equal({ Era: 9 }),
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getValidatorRewardByBlockHash',
    invoke: c => c.getValidatorRewardByBlockHash(PK, HASH_HEX),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params =>
      expect(params.era_identifier).to.deep.equal({
        Block: { Hash: HASH_HEX }
      }),
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getValidatorRewardByBlockHeight',
    invoke: c => c.getValidatorRewardByBlockHeight(PK, 42),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params =>
      expect(params.era_identifier).to.deep.equal({
        Block: { Height: 42 }
      }),
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getLatestDelegatorReward',
    invoke: c => c.getLatestDelegatorReward(PK, PK),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params => {
      expect(params.validator).to.equal(PK.toHex());
      expect(params.delegator).to.equal(PK.toHex());
    },
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getDelegatorRewardByEraID',
    invoke: c => c.getDelegatorRewardByEraID(PK, PK, 9),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params =>
      expect(params.era_identifier).to.deep.equal({ Era: 9 }),
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getDelegatorRewardByBlockHash',
    invoke: c => c.getDelegatorRewardByBlockHash(PK, PK, HASH_HEX),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params =>
      expect(params.era_identifier).to.deep.equal({
        Block: { Hash: HASH_HEX }
      }),
    checkResult: result => expect(result.eraID).to.equal(5)
  },
  {
    name: 'getDelegatorRewardByBlockHeight',
    invoke: c => c.getDelegatorRewardByBlockHeight(PK, PK, 42),
    expectedMethod: Method.GetReward,
    results: { [Method.GetReward]: rewardResult },
    checkParams: params =>
      expect(params.era_identifier).to.deep.equal({
        Block: { Height: 42 }
      }),
    checkResult: result => expect(result.eraID).to.equal(5)
  },

  // --- auction info (v1 direct calls; v2-to-v1 fallback is covered separately) -----
  {
    name: 'getLatestAuctionInfoV1',
    invoke: c => c.getLatestAuctionInfoV1(),
    expectedMethod: Method.GetAuctionInfo,
    results: { [Method.GetAuctionInfo]: auctionStateV1Result(100) },
    checkParams: params => expect(params).to.be.null,
    checkResult: result => expect(result.auctionState.blockHeight).to.equal(100)
  },
  {
    name: 'getAuctionInfoV1ByHash',
    invoke: c => c.getAuctionInfoV1ByHash(HASH_HEX),
    expectedMethod: Method.GetAuctionInfo,
    results: { [Method.GetAuctionInfo]: auctionStateV1Result(100) },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Hash: HASH_HEX }),
    checkResult: result => expect(result.auctionState.blockHeight).to.equal(100)
  },
  {
    name: 'getAuctionInfoV1ByHeight',
    invoke: c => c.getAuctionInfoV1ByHeight(42),
    expectedMethod: Method.GetAuctionInfo,
    results: { [Method.GetAuctionInfo]: auctionStateV1Result(100) },
    checkParams: params =>
      expect(params.block_identifier).to.deep.equal({ Height: 42 }),
    checkResult: result => expect(result.auctionState.blockHeight).to.equal(100)
  }
];

describe('RpcClient — method table (request method, param marshalling, typed result)', () => {
  for (const tc of cases) {
    it(tc.name, async () => {
      const { handler, requests } = createHandler({
        ...baseResults,
        ...tc.results
      });
      const client = new RpcClient(handler);

      const result = await tc.invoke(client);

      const call = requests.find(r => r.method === tc.expectedMethod);
      expect(call, `expected a ${tc.expectedMethod} request to have been sent`)
        .to.exist;
      tc.checkParams?.(call!.params);
      tc.checkResult(result);
    });
  }
});

describe('RpcClient — getDeploy rejects a deploy whose args cannot be represented', () => {
  const withSessionArgs = (args: unknown[]) => {
    const json = JSON.parse(JSON.stringify(infoGetDeployJson));
    json.deploy.session.StoredContractByHash.args = args;
    return json;
  };
  const amount = infoGetDeployJson.deploy.session.StoredContractByHash.args[1];

  it('fails the whole response for a duplicate arg name the hash does not cover', async () => {
    const { handler } = createHandler({
      ...baseResults,
      [Method.GetDeploy]: withSessionArgs([amount, amount])
    });

    await expect(new RpcClient(handler).getDeploy(HASH_HEX)).rejects.toThrow(
      /Invalid deploy hash or body hash/
    );
  });

  it.each([
    [
      'an arg type the SDK does not know',
      [['amount', { bytes: '00', parsed: null, cl_type: 'SomeFutureType' }]],
      'SomeFutureType'
    ]
  ])(
    'fails the whole response for %s, naming the reason',
    async (_, args, reason) => {
      const { handler } = createHandler({
        ...baseResults,
        [Method.GetDeploy]: withSessionArgs(args)
      });
      const error = await new RpcClient(handler).getDeploy(HASH_HEX).then(
        () => undefined,
        (e: Error) => e
      );
      expect(error?.message).toMatch(
        /^Error parsing InfoGetDeployResult response data: /
      );
      expect(error?.message).toContain(reason);
      expect((error?.cause as Error | undefined)?.message).toContain(reason);
    }
  );
});

describe('RpcClient — PurseIdentifier variants', () => {
  it.each([
    [
      'public key',
      PurseIdentifier.fromPublicKey(PK),
      { main_purse_under_public_key: PK.toHex() }
    ],
    [
      'account hash',
      PurseIdentifier.fromAccountHash(PK_ACCOUNT_HASH),
      { main_purse_under_account_hash: PK_ACCOUNT_HASH_JSON }
    ],
    [
      'entity addr',
      PurseIdentifier.fromEntityAddr(PK_ENTITY_ADDR),
      { main_purse_under_entity_addr: PK_ENTITY_ADDR.toPrefixedString() }
    ],
    [
      'uref',
      PurseIdentifier.fromUref(PK_UREF),
      { purse_uref: PK_UREF.toPrefixedString() }
    ]
  ])(
    'marshals the %s variant under its own request key',
    async (_label, identifier, expectedParam) => {
      const { handler, requests } = createHandler({
        ...baseResults,
        [Method.QueryBalance]: { api_version: '2.0.0', balance: '1' }
      });
      const client = new RpcClient(handler);

      await client.queryLatestBalance(identifier);

      expect(requests[0].params.purse_identifier).to.deep.equal(expectedParam);
    }
  );
});

describe('RpcClient — getAccountInfo local validation', () => {
  it('throws before making any RPC call when the account identifier has neither hash nor key', async () => {
    const { handler, requests } = createHandler(baseResults);
    const client = new RpcClient(handler);

    await expect(
      client.getAccountInfo(null, new AccountIdentifier())
    ).rejects.toThrow('account identifier is empty');
    expect(requests).to.have.lengthOf(0);
  });
});

describe('RpcClient — getStateEntity account spellings', () => {
  const entityResult = (entity: unknown) => ({
    api_version: '2.0.0',
    entity,
    merkle_proof: 'proof'
  });

  const fetchEntity = async (entity: unknown) => {
    const { handler } = createHandler({
      ...baseResults,
      [Method.GetStateEntity]: entityResult(entity)
    });
    return await new RpcClient(handler).getLatestEntity(
      EntityIdentifier.fromPublicKey(PK)
    );
  };

  // A 2.x node keys an account entity `Account`; only 1.x says `LegacyAccount`.
  it.each([['Account'], ['LegacyAccount']])(
    'resolves an entity keyed %s to legacyAccount',
    async key => {
      const result = await fetchEntity({
        [key]: stateGetAccountInfoJson.account
      });

      expect(result.entity.legacyAccount).to.not.be.undefined;
      expect(
        result.entity.legacyAccount!.accountHash.toPrefixedString()
      ).to.equal(stateGetAccountInfoJson.account.account_hash);
      expect(result.entity.addressableEntity).to.be.undefined;
    }
  );

  it('does not invent an account when the response carries no entity', async () => {
    const result = await fetchEntity(null);

    expect(result.entity).to.be.undefined;
  });

  it('re-serializes an Account payload as LegacyAccount, and keeps the original in rawJSON', async () => {
    const entity = { Account: stateGetAccountInfoJson.account };
    const result = await fetchEntity(entity);

    const plain: any = new TypedJSON(StateGetEntityResult).toPlainJson(result);

    expect(Object.keys(plain.entity)).to.deep.equal(['LegacyAccount']);
    expect(result.rawJSON.entity).to.deep.equal(entity);
  });
});

describe('RpcClient — auction info v2 -> v1 fallback', () => {
  it('getLatestAuctionInfo retries against v1 when v2 is not found, and returns the v1-derived state', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.GetAuctionInfoV2]: methodNotFound(),
      [Method.GetAuctionInfo]: auctionStateV1Result(55)
    });
    const client = new RpcClient(handler);

    const result = await client.getLatestAuctionInfo();

    expect(requests.map(r => r.method)).to.deep.equal([
      Method.GetAuctionInfoV2,
      Method.GetAuctionInfo
    ]);
    expect(result.auctionState.blockHeight).to.equal(55);
  });

  it('getAuctionInfoByHash retries against v1 when v2 is not found', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.GetAuctionInfoV2]: methodNotFound(),
      [Method.GetAuctionInfo]: auctionStateV1Result(55)
    });
    const client = new RpcClient(handler);

    const result = await client.getAuctionInfoByHash(HASH_HEX);

    expect(requests.map(r => r.method)).to.deep.equal([
      Method.GetAuctionInfoV2,
      Method.GetAuctionInfo
    ]);
    expect(result.auctionState.blockHeight).to.equal(55);
  });

  it('getAuctionInfoByHeight retries against v1 when v2 is not found', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.GetAuctionInfoV2]: methodNotFound(),
      [Method.GetAuctionInfo]: auctionStateV1Result(55)
    });
    const client = new RpcClient(handler);

    const result = await client.getAuctionInfoByHeight(42);

    expect(requests.map(r => r.method)).to.deep.equal([
      Method.GetAuctionInfoV2,
      Method.GetAuctionInfo
    ]);
    expect(result.auctionState.blockHeight).to.equal(55);
  });

  it('does not fall back to v1 when the v2 failure is unrelated to method availability', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.GetAuctionInfoV2]: new RpcFailure(-32000, 'Internal error'),
      [Method.GetAuctionInfo]: auctionStateV1Result(55)
    });
    const client = new RpcClient(handler);

    await expect(client.getLatestAuctionInfo()).rejects.toThrow(
      'Internal error'
    );
    expect(requests.map(r => r.method)).to.deep.equal([
      Method.GetAuctionInfoV2
    ]);
  });

  it('does not call v2 at all for the explicit V2 accessor', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.GetAuctionInfoV2]: auctionStateV2Result(77)
    });
    const client = new RpcClient(handler);

    const result = await client.getLatestAuctionInfoV2();

    expect(requests.map(r => r.method)).to.deep.equal([
      Method.GetAuctionInfoV2
    ]);
    expect(result.auctionState.blockHeight).to.equal(77);
  });
});

describe('RpcClient — strict response parsing', () => {
  const strictCases: {
    name: string;
    method: Method;
    result: unknown;
    invoke: (client: RpcClient) => Promise<unknown>;
  }[] = [
    {
      name: 'getDeploy',
      method: Method.GetDeploy,
      result: { api_version: '2', deploy: 'x' },
      invoke: c => c.getDeploy(HASH_HEX)
    },
    {
      name: 'getDeployFinalizedApproval',
      method: Method.GetDeploy,
      result: { api_version: '2', deploy: 'x' },
      invoke: c => c.getDeployFinalizedApproval(HASH_HEX)
    },
    {
      name: 'getTransactionByTransactionHash',
      method: Method.GetTransaction,
      result: { api_version: '2', transaction: 'x' },
      invoke: c => c.getTransactionByTransactionHash(HASH_HEX)
    },
    {
      name: 'getTransactionByDeployHash',
      method: Method.GetTransaction,
      result: { api_version: '2', transaction: 'x' },
      invoke: c => c.getTransactionByDeployHash(HASH_HEX)
    },
    {
      name: 'getTransactionFinalizedApprovalByTransactionHash',
      method: Method.GetTransaction,
      result: { api_version: '2', transaction: 'x' },
      invoke: c => c.getTransactionFinalizedApprovalByTransactionHash(HASH_HEX)
    },
    {
      name: 'getTransactionFinalizedApprovalByDeployHash',
      method: Method.GetTransaction,
      result: { api_version: '2', transaction: 'x' },
      invoke: c => c.getTransactionFinalizedApprovalByDeployHash(HASH_HEX)
    },
    {
      name: 'getLatestBlockTransfers',
      method: Method.GetBlockTransfers,
      result: { api_version: '2', block_hash: HASH_HEX, transfers: 'x' },
      invoke: c => c.getLatestBlockTransfers()
    },
    {
      name: 'getBlockTransfersByHash',
      method: Method.GetBlockTransfers,
      result: { api_version: '2', block_hash: HASH_HEX, transfers: 'x' },
      invoke: c => c.getBlockTransfersByHash(HASH_HEX)
    },
    {
      name: 'getBlockTransfersByHeight',
      method: Method.GetBlockTransfers,
      result: { api_version: '2', block_hash: HASH_HEX, transfers: 'x' },
      invoke: c => c.getBlockTransfersByHeight(42)
    }
  ];

  for (const { name, method, result, invoke } of strictCases) {
    it(`${name} rejects a response with a mistyped member`, async () => {
      const { handler } = createHandler({ [method]: result });
      const client = new RpcClient(handler);

      await expect(invoke(client)).rejects.toThrow(/Error parsing/);
    });
  }

  const deployGetters: [string, (c: RpcClient) => Promise<unknown>][] = [
    ['getDeploy', c => c.getDeploy(DEPLOY_HASH)],
    [
      'getDeployFinalizedApproval',
      c => c.getDeployFinalizedApproval(DEPLOY_HASH)
    ]
  ];
  for (const [name, invoke] of deployGetters) {
    for (const deploy of [undefined, null, 0, '']) {
      it(`${name} rejects deploy: ${JSON.stringify(deploy)} as a parse error`, async () => {
        const { handler } = createHandler({
          [Method.GetDeploy]: { api_version: '2', deploy }
        });

        const err = await invoke(new RpcClient(handler)).catch(e => e);
        expect(err).not.toBeInstanceOf(TypeError);
        expect((err as Error).message).toBe(
          'Error parsing InfoGetDeployResult response data: missing deploy'
        );
      });
    }
  }

  const transactionGetters: [string, (c: RpcClient) => Promise<unknown>][] = [
    [
      'getTransactionByTransactionHash',
      c => c.getTransactionByTransactionHash(HASH_HEX)
    ],
    [
      'getTransactionByDeployHash',
      c => c.getTransactionByDeployHash(DEPLOY_HASH)
    ],
    [
      'getTransactionFinalizedApprovalByTransactionHash',
      c => c.getTransactionFinalizedApprovalByTransactionHash(HASH_HEX)
    ],
    [
      'getTransactionFinalizedApprovalByDeployHash',
      c => c.getTransactionFinalizedApprovalByDeployHash(DEPLOY_HASH)
    ]
  ];
  for (const [name, invoke] of transactionGetters) {
    for (const body of [
      {},
      { transaction: null, deploy: null },
      { transaction: { Version1: null, Deploy: null } }
    ]) {
      it(`${name} rejects ${JSON.stringify(body)} without a TypeError`, async () => {
        const { handler } = createHandler({
          [Method.GetTransaction]: { api_version: '2', ...body }
        });

        const err = await invoke(new RpcClient(handler)).catch(e => e);
        expect(err).toBeInstanceOf(Error);
        expect(err).not.toBeInstanceOf(TypeError);
      });
    }
  }

  // Minifiers rename classes, so the message must not be built from the constructor's name.
  const withMangledName = async (type: object, run: () => Promise<void>) => {
    const original = Object.getOwnPropertyDescriptor(type, 'name')!;
    Object.defineProperty(type, 'name', { ...original, value: 'e' });
    try {
      await run();
    } finally {
      Object.defineProperty(type, 'name', original);
    }
  };

  it('names the response type in a strict parse error under a minified class name', async () => {
    const { handler } = createHandler({
      [Method.GetDeploy]: { api_version: '2', deploy: 'x' }
    });

    await withMangledName(InfoGetDeployResult, async () => {
      await expect(
        new RpcClient(handler).getDeploy(DEPLOY_HASH)
      ).rejects.toThrow(/^Error parsing InfoGetDeployResult response data: /);
    });
  });

  it('names the response type in a lenient parse error under a minified class name', async () => {
    const { handler } = createHandler({ [Method.GetStatus]: 'null' });

    await withMangledName(InfoGetStatusResult, async () => {
      await expect(new RpcClient(handler).getStatus()).rejects.toThrow(
        'Error parsing InfoGetStatusResult response data'
      );
    });
  });

  it('getStatus still resolves when a member has the wrong type', async () => {
    const { handler } = createHandler({
      [Method.GetStatus]: {
        ...getStatusJson.result,
        last_added_block_info: 'x'
      }
    });
    const client = new RpcClient(handler);

    await expect(client.getStatus()).resolves.toBeDefined();
  });

  it('getLatestAuctionInfoV2 still resolves when a member has the wrong type', async () => {
    const { handler } = createHandler({
      [Method.GetAuctionInfoV2]: {
        ...auctionStateV2Result(77),
        auction_state: 'x'
      }
    });
    const client = new RpcClient(handler);

    await expect(client.getLatestAuctionInfoV2()).resolves.toBeDefined();
  });
});

describe('RpcClient — putDeploy / putTransaction', () => {
  const transferTransaction = new NativeTransferBuilder()
    .from(PK)
    .target(PK)
    .amount('2500000000')
    .chainName('casper-net-1')
    .payment(100_000_000)
    .build();
  transferTransaction.sign(senderKey);

  const transferDeployWrapper = new NativeTransferBuilder()
    .from(PK)
    .target(PK)
    .amount('2500000000')
    .chainName('casper-net-1')
    .payment(100_000_000)
    .buildFor1_5();
  const transferDeploy = transferDeployWrapper.getDeploy()!;
  transferDeploy.sign(senderKey);

  it('putDeploy sends the deploy and unwraps the typed hash', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.PutDeploy]: { api_version: '2.0.0', deploy_hash: HASH_HEX }
    });
    const client = new RpcClient(handler);

    const result = await client.putDeploy(transferDeploy);

    const call = requests.find(r => r.method === Method.PutDeploy)!;
    expect(call.params.deploy.hash).to.equal(transferDeploy.hash.toHex());
    expect(result.deployHash.toHex()).to.equal(HASH_HEX);
  });

  it('putTransaction sends the TransactionV1 wrapper and unwraps the typed hash', async () => {
    const { handler, requests } = createHandler({
      ...baseResults,
      [Method.PutTransaction]: {
        api_version: '2.0.0',
        transaction_hash: { Version1: HASH_HEX }
      }
    });
    const client = new RpcClient(handler);

    const result = await client.putTransaction(transferTransaction);

    const call = requests.find(r => r.method === Method.PutTransaction)!;
    expect(call.params.transaction.Version1.hash).to.equal(
      transferTransaction.hash.transactionV1?.toHex()
    );
    expect(result.transactionHash.transactionV1?.toHex()).to.equal(HASH_HEX);
  });
});

describe('RpcClient — waitForTransaction', () => {
  const buildSignedTransfer = () => {
    const tx = new NativeTransferBuilder()
      .from(PK)
      .target(PK)
      .amount('2500000000')
      .chainName('casper-net-1')
      .payment(100_000_000)
      .build();
    tx.sign(senderKey);
    return tx;
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('polls until execution info appears, then resolves with the typed result', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedTransfer();
    const txV1 = transaction.getTransactionV1()!;
    const pendingResult = {
      api_version: '2.0.0',
      transaction: {
        Version1: TransactionV1.toJSON(txV1)
      }
    };
    const confirmedResult = {
      ...pendingResult,
      execution_info: {
        block_hash: HASH_HEX,
        block_height: 1,
        execution_result: {
          Version1: {
            Success: {
              cost: '1',
              effect: { operations: [], transforms: [] },
              transfers: []
            }
          }
        }
      }
    };

    let call = 0;
    const params: any[] = [];
    const handler: IHandler = {
      processCall: vi.fn(async request => {
        if (request.method !== Method.GetTransaction) {
          throw new Error('unexpected method ' + request.method);
        }
        call += 1;
        params.push(request.params);
        return {
          version: '2.0',
          id: request.id,
          result: call < 3 ? pendingResult : confirmedResult
        } as unknown as RpcResponse;
      })
    };
    const client = new RpcClient(handler);

    const resultPromise = client.waitForTransaction(transaction, 60_000);
    await vi.advanceTimersByTimeAsync(2000);
    const result = await resultPromise;

    expect(call).to.equal(3);
    for (const p of params) {
      expect(p.transaction_hash).to.deep.equal({
        Version1: transaction.hash.toHex()
      });
    }
    expect(result.executionInfo?.executionResult.cost).to.equal(1);
  });

  it('rejects once the retry budget on transient errors is exhausted, without waiting in real time', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedTransfer();
    const processCall = vi.fn(async () => {
      throw new Error('network down');
    });
    const client = new RpcClient({ processCall });

    const resultPromise = client.waitForTransaction(transaction, 60_000);
    const assertion = expect(resultPromise).rejects.toThrow(
      /Failed after 3 retries/
    );
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
    expect(processCall).toHaveBeenCalledTimes(4);
  });

  it('retries after a transient error and resolves once the transaction executed', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedTransfer();
    const executedResult = {
      api_version: '2.0.0',
      transaction: {
        Version1: TransactionV1.toJSON(transaction.getTransactionV1()!)
      },
      execution_info: {
        block_hash: HASH_HEX,
        block_height: 1,
        execution_result: {
          Version1: {
            Success: {
              cost: '1',
              effect: { operations: [], transforms: [] },
              transfers: []
            }
          }
        }
      }
    };
    const processCall = vi
      .fn<IHandler['processCall']>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockImplementation(
        async request =>
          ({
            version: '2.0',
            id: request.id,
            result: executedResult
          }) as unknown as RpcResponse
      );
    const client = new RpcClient({ processCall });

    const resultPromise = client.waitForTransaction(transaction, 60_000);
    await vi.advanceTimersByTimeAsync(5000);
    const result = await resultPromise;

    expect(processCall).toHaveBeenCalledTimes(2);
    expect(result.executionInfo?.executionResult.cost).to.equal(1);
  });

  it('rejects with a timeout once the deadline passes while the transaction stays unconfirmed', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedTransfer();
    const txV1 = transaction.getTransactionV1()!;
    // Accepted by the node but never executed, so `executionInfo` stays absent
    // and the poll loop can only ever end at the deadline.
    const pendingResult = {
      api_version: '2.0.0',
      transaction: {
        Version1: TransactionV1.toJSON(txV1)
      }
    };
    const handler: IHandler = {
      processCall: vi.fn(
        async request =>
          ({
            version: '2.0',
            id: request.id,
            result: pendingResult
          }) as unknown as RpcResponse
      )
    };
    const client = new RpcClient(handler);

    const resultPromise = client.waitForTransaction(transaction, 1000);
    const assertion = expect(resultPromise).rejects.toThrow('Timeout');
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
  });

  it('rejects with a timeout when an RPC call never settles', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedTransfer();
    const processCall = vi.fn(() => new Promise<RpcResponse>(() => {}));
    const client = new RpcClient({ processCall });

    const resultPromise = client.waitForTransaction(transaction, 1000);
    const assertion = expect(resultPromise).rejects.toThrow('Timeout');
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    expect(processCall).toHaveBeenCalledTimes(1);
  });

  it('stops polling once it has timed out', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedTransfer();
    const txV1 = transaction.getTransactionV1()!;
    let calls = 0;
    const handler: IHandler = {
      processCall: vi.fn(async request => {
        calls++;
        return {
          version: '2.0',
          id: request.id,
          result: {
            api_version: '2.0.0',
            transaction: { Version1: TransactionV1.toJSON(txV1) }
          }
        } as unknown as RpcResponse;
      })
    };
    const client = new RpcClient(handler);

    const resultPromise = client.waitForTransaction(transaction, 1000);
    const assertion = expect(resultPromise).rejects.toThrow('Timeout');
    await vi.advanceTimersByTimeAsync(2000);
    await assertion;

    const callsAtTimeout = calls;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).to.equal(callsAtTimeout);
  });

  const buildSignedDeployTransfer = () => {
    const tx = new NativeTransferBuilder()
      .from(PK)
      .target(PK)
      .amount('2500000000')
      .id(1)
      .chainName('casper-net-1')
      .payment(100_000_000)
      .buildFor1_5();
    tx.sign(senderKey);
    return tx;
  };

  const deployHandler = (
    transaction: ReturnType<typeof buildSignedDeployTransfer>,
    executedFromCall: number
  ) => {
    const params: any[] = [];
    const pendingResult = {
      api_version: '2.0.0',
      transaction: { Deploy: Deploy.toJSON(transaction.getDeploy()!) }
    };
    const confirmedResult = {
      ...pendingResult,
      execution_info: {
        block_hash: HASH_HEX,
        block_height: 1,
        execution_result: {
          Version1: {
            Success: {
              cost: '1',
              effect: { operations: [], transforms: [] },
              transfers: []
            }
          }
        }
      }
    };
    const handler: IHandler = {
      processCall: vi.fn(async request => {
        params.push(request.params);
        return {
          version: '2.0',
          id: request.id,
          result:
            params.length >= executedFromCall ? confirmedResult : pendingResult
        } as unknown as RpcResponse;
      })
    };
    return { handler, params };
  };

  it('looks up a Deploy-backed transaction by its Deploy hash', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedDeployTransfer();
    const { handler, params } = deployHandler(transaction, 3);
    const client = new RpcClient(handler);

    const resultPromise = client.waitForTransaction(transaction, 60_000);
    await vi.advanceTimersByTimeAsync(2000);
    const result = await resultPromise;

    expect(params.length).to.equal(3);
    for (const p of params) {
      expect(p.transaction_hash).to.deep.equal({
        Deploy: transaction.hash.toHex()
      });
    }
    expect(result.executionInfo?.executionResult).toBeDefined();
  });

  it('times out on a Deploy-backed transaction that never executes, still asking by Deploy hash', async () => {
    vi.useFakeTimers();
    const transaction = buildSignedDeployTransfer();
    const { handler, params } = deployHandler(transaction, Infinity);
    const client = new RpcClient(handler);

    const resultPromise = client.waitForTransaction(transaction, 1000);
    const assertion = expect(resultPromise).rejects.toThrow('Timeout');
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;

    expect(params.length).toBeGreaterThan(0);
    for (const p of params) {
      expect(p.transaction_hash).to.deep.equal({
        Deploy: transaction.hash.toHex()
      });
    }
  });
});

function tamperSessionAmount(resultJson: any): any {
  const copy = structuredClone(resultJson);
  const session = copy.deploy.session;
  const args = (Object.values(session)[0] as any).args;
  const amount = args.find(([name]: [string]) => name === 'amount')[1];
  amount.bytes =
    amount.bytes.slice(0, -2) + (amount.bytes.endsWith('00') ? '01' : '00');
  return copy;
}

function tamperApproval(resultJson: any): any {
  const copy = structuredClone(resultJson);
  const approval = copy.deploy.approvals[0];
  const flipped = approval.signature[10] === '0' ? '1' : '0';
  approval.signature =
    approval.signature.slice(0, 10) + flipped + approval.signature.slice(11);
  return copy;
}

describe('RpcClient — Deploy validation on the strict set', () => {
  it('getDeploy resolves an honest deploy', async () => {
    const { handler } = createHandler({
      [Method.GetDeploy]: infoGetDeployJson
    });
    const result = await new RpcClient(handler).getDeploy(DEPLOY_HASH);

    expect(result.deploy.hash.toHex()).to.equal(infoGetDeployJson.deploy.hash);
  });

  it('getDeploy rejects a tampered amount under the real hash', async () => {
    const { handler } = createHandler({
      [Method.GetDeploy]: tamperSessionAmount(infoGetDeployJson)
    });

    await expect(new RpcClient(handler).getDeploy(HASH_HEX)).rejects.toThrow(
      /Invalid deploy hash or body hash/
    );
  });

  it('getDeploy rejects a tampered approval', async () => {
    const { handler } = createHandler({
      [Method.GetDeploy]: tamperApproval(infoGetDeployJson)
    });

    await expect(new RpcClient(handler).getDeploy(HASH_HEX)).rejects.toThrow(
      /invalid (approval )?signature/i
    );
  });

  it('InfoGetDeployResultV1Compatible does not yield a tampered Deploy', () => {
    const tampered = tamperSessionAmount(infoGetDeployJson);
    let deploy: unknown;
    try {
      deploy = new TypedJSON(InfoGetDeployResultV1Compatible).parse(
        tampered
      )?.deploy;
    } catch {
      deploy = undefined;
    }

    expect(deploy).toBeUndefined();
  });

  it('getTransactionByDeployHash rejects a tampered legacy deploy member', async () => {
    const { handler } = createHandler({
      [Method.GetTransaction]: tamperSessionAmount(infoGetDeployJson)
    });

    await expect(
      new RpcClient(handler).getTransactionByDeployHash(DEPLOY_HASH)
    ).rejects.toThrow(/Invalid deploy hash or body hash/);
  });

  it('getTransactionByDeployHash rejects a tampered TransactionWrapper Deploy member', async () => {
    const tampered = tamperSessionAmount(infoGetDeployJson);
    const { handler } = createHandler({
      [Method.GetTransaction]: {
        api_version: tampered.api_version,
        transaction: { Deploy: tampered.deploy }
      }
    });

    await expect(
      new RpcClient(handler).getTransactionByDeployHash(DEPLOY_HASH)
    ).rejects.toThrow(/Invalid deploy hash or body hash/);
  });
});

describe('RpcClient — responses are bound to the requested hash', () => {
  const buildSignedDeploy = (amount: string) => {
    const wrapper = new NativeTransferBuilder()
      .from(PK)
      .target(PK)
      .amount(amount)
      .chainName('casper-net-1')
      .payment(100_000_000)
      .buildFor1_5();
    const deploy = wrapper.getDeploy()!;
    deploy.sign(senderKey);
    return deploy;
  };

  const buildSignedTransfer = (amount: string) => {
    const tx = new NativeTransferBuilder()
      .from(PK)
      .target(PK)
      .amount(amount)
      .chainName('casper-net-1')
      .payment(100_000_000)
      .build();
    tx.sign(senderKey);
    return tx;
  };

  const deployH = buildSignedDeploy('2500000000');
  const deployK = buildSignedDeploy('2600000000');
  const H = deployH.hash.toHex();
  const K = deployK.hash.toHex();
  const resultFor = (deploy: typeof deployH) => ({
    api_version: '2.0.0',
    deploy: Deploy.toJSON(deploy)
  });
  const mismatch = `RPC response hash mismatch: requested ${H}, got ${K}`;

  const clientReturning = (method: Method, result: unknown) =>
    new RpcClient(createHandler({ [method]: result }).handler);

  it('getDeploy resolves when the hash matches', async () => {
    const client = clientReturning(Method.GetDeploy, resultFor(deployH));

    await expect(client.getDeploy(H)).resolves.toBeDefined();
  });

  it('getDeploy resolves for an upper-case request', async () => {
    const client = clientReturning(Method.GetDeploy, resultFor(deployH));

    await expect(client.getDeploy(H.toUpperCase())).resolves.toBeDefined();
  });

  it('getDeploy rejects a different valid deploy', async () => {
    const client = clientReturning(Method.GetDeploy, resultFor(deployK));

    await expect(client.getDeploy(H)).rejects.toThrow(mismatch);
  });

  it('getDeployFinalizedApproval rejects a different valid deploy', async () => {
    const client = clientReturning(Method.GetDeploy, resultFor(deployK));

    await expect(client.getDeployFinalizedApproval(H)).rejects.toThrow(
      mismatch
    );
  });

  it('getTransactionByTransactionHash rejects a different valid V1 transaction', async () => {
    const txH = buildSignedTransfer('2500000000');
    const txK = buildSignedTransfer('2600000000');
    const client = clientReturning(Method.GetTransaction, {
      api_version: '2.0.0',
      transaction: { Version1: TransactionV1.toJSON(txK.getTransactionV1()!) }
    });
    const requested = txH.hash.transactionV1!.toHex();
    const got = txK.hash.transactionV1!.toHex();

    await expect(
      client.getTransactionByTransactionHash(requested)
    ).rejects.toThrow(
      `RPC response hash mismatch: requested ${requested}, got ${got}`
    );
  });

  const deployTxResult = resultFor(deployK);

  it('getTransactionByDeployHash rejects a different valid deploy', async () => {
    const client = clientReturning(Method.GetTransaction, deployTxResult);

    await expect(client.getTransactionByDeployHash(H)).rejects.toThrow(
      mismatch
    );
  });

  it('getTransactionFinalizedApprovalByTransactionHash rejects a different valid transaction', async () => {
    const client = clientReturning(Method.GetTransaction, deployTxResult);

    await expect(
      client.getTransactionFinalizedApprovalByTransactionHash(H)
    ).rejects.toThrow(mismatch);
  });

  it('getTransactionFinalizedApprovalByDeployHash rejects a different valid deploy', async () => {
    const client = clientReturning(Method.GetTransaction, deployTxResult);

    await expect(
      client.getTransactionFinalizedApprovalByDeployHash(H)
    ).rejects.toThrow(mismatch);
  });

  describe('getBlockTransfersByHash', () => {
    const transfersOf = (blockHash: string | null) => ({
      api_version: '2.0.0',
      block_hash: blockHash,
      transfers: [
        {
          Version2: {
            amount: '100',
            transaction_hash: { Version1: HASH_HEX_2 },
            from: { AccountHash: 'account-hash-' + '11'.repeat(32) },
            gas: '0',
            id: 1,
            source: 'uref-' + '33'.repeat(32) + '-007',
            target: 'uref-' + '44'.repeat(32) + '-004',
            to: null
          }
        }
      ]
    });
    const blockH = 'ab'.repeat(32);
    const blockK = 'cd'.repeat(32);

    it('resolves when the block hash matches, in any case', async () => {
      const client = clientReturning(
        Method.GetBlockTransfers,
        transfersOf(blockH)
      );

      await expect(
        client.getBlockTransfersByHash(blockH.toUpperCase())
      ).resolves.toBeDefined();
    });

    it("rejects another block's transfers", async () => {
      const client = clientReturning(
        Method.GetBlockTransfers,
        transfersOf(blockK)
      );

      await expect(client.getBlockTransfersByHash(blockH)).rejects.toThrow(
        `RPC response hash mismatch: requested ${blockH}, got ${blockK}`
      );
    });

    it('rejects transfers without a block hash', async () => {
      const client = clientReturning(
        Method.GetBlockTransfers,
        transfersOf(null)
      );

      await expect(client.getBlockTransfersByHash(blockH)).rejects.toThrow(
        'RPC response hash mismatch'
      );
    });
  });

  it('waitForDeploy rejects with the mismatch in the cause chain', async () => {
    vi.useFakeTimers();
    try {
      const client = clientReturning(Method.GetDeploy, resultFor(deployK));

      const pending = client.waitForDeploy(deployH, 60_000);
      const assertion = expect(pending).rejects.toSatisfy(
        (e: Error) =>
          /Failed after 3 retries/.test(e.message) &&
          (e.cause as Error).message === mismatch
      );
      await vi.advanceTimersByTimeAsync(5000);
      await assertion;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('RpcClient — lossless transport through HttpHandler', () => {
  const endpoint = 'http://localhost:7777/rpc';
  const transfersBody = (id: string) =>
    '{"jsonrpc":"2.0","result":{"api_version":"2.0.0","block_hash":"' +
    HASH_HEX +
    '","transfers":[{"Version2":{"amount":"100","transaction_hash":{"Version1":"' +
    HASH_HEX_2 +
    '"},"from":{"AccountHash":"account-hash-' +
    '11'.repeat(32) +
    '"},"gas":"0","id":' +
    id +
    ',"source":"uref-' +
    '33'.repeat(32) +
    '-007","target":"uref-' +
    '44'.repeat(32) +
    '-004","to":null}}]}}';

  const clientFor = (kind: 'fetch' | 'axios', body: string) => {
    sinon.stub(global, 'fetch').resolves(new Response(body, { status: 200 }));
    return new RpcClient(new HttpHandler(endpoint, kind));
  };

  afterEach(() => {
    sinon.restore();
  });

  for (const kind of ['fetch', 'axios'] as const) {
    it(`${kind}: getBlockTransfersByHash reads a transfer id above 2^53`, async () => {
      const client = clientFor(kind, transfersBody('9007199254740993'));
      const result = await client.getBlockTransfersByHash(HASH_HEX);

      expect(result.transfers[0].id).to.equal(Number('9007199254740993'));
      expect(result.transfers[0].exactId).to.equal('9007199254740993');
    });
  }

  it('reads the transfers of mainnet block 500001', async () => {
    const client = clientFor('fetch', mainnetBlock500001TransfersBody);
    const result = await client.getBlockTransfersByHash(
      '52821d9894abd120444a466eae2533739fdb5144feb9263c28371a5f52677fcd'
    );

    expect(result.transfers).to.have.lengthOf(1);
    expect(result.transfers[0].exactId).to.equal('1643249708140839113');
    expect(result.transfers[0].amount.toString()).to.equal('39999900000000');
  });

  it('getBlockTransfersByHash resolves a safe transfer id exactly', async () => {
    const client = clientFor('fetch', transfersBody('9007199254740991'));
    const result = await client.getBlockTransfersByHash(HASH_HEX);
    expect(result.transfers[0].id).to.equal(9007199254740991);
  });

  it('getBlockTransfersByHash resolves a null transfer id', async () => {
    const client = clientFor('fetch', transfersBody('null'));
    const result = await client.getBlockTransfersByHash(HASH_HEX);
    expect(result.transfers[0].id ?? undefined).to.equal(undefined);
  });

  it('keeps a bid maximum_delegation_amount above 2^53 exact', async () => {
    const auction = JSON.parse(JSON.stringify(auctionStateV2Json));
    const text = JSON.stringify({
      jsonrpc: '2.0',
      result: { api_version: '2.0.0', auction_state: auction }
    }).replace(
      '"maximum_delegation_amount":"1000000000000000"',
      '"maximum_delegation_amount":1000000000000000001'
    );
    expect(text).to.contain(':1000000000000000001');
    const client = clientFor('fetch', text);
    const result = await client.getLatestAuctionInfoV2();
    expect(
      result.auctionState.bids[0].bid.validator?.maximumDelegationAmount
    ).to.equal(BigInt('1000000000000000001'));
  });

  it('getStatus never rounds a lenient number member above 2^53', async () => {
    const result = {
      ...getStatusJson.result,
      available_block_range: { low: 0, high: 1 }
    };
    const text = JSON.stringify({ jsonrpc: '2.0', result }).replace(
      '"high":1}',
      '"high":9007199254740993}'
    );
    expect(text).to.contain(':9007199254740993');
    const client = clientFor('fetch', text);
    let status: Awaited<ReturnType<RpcClient['getStatus']>> | undefined;
    let thrown: unknown;
    try {
      status = await client.getStatus();
    } catch (err) {
      thrown = err;
    }
    expect(status?.availableBlockRange?.high).to.not.equal(9007199254740992);
    expect((thrown as Error).message).to.contain(
      'Error parsing InfoGetStatusResult response data'
    );
  });
});

describe('RpcClient — deploys whose argument bytes are not canonical', () => {
  const NON_CANONICAL = [
    'nonAsciiStringFrom5x',
    'trailingByteAfterU8',
    'duplicateArgName',
    'listCountExceedsBytes',
    'optionTag2'
  ] as const;
  const ALL = ['canonical', ...NON_CANONICAL] as const;

  const deployResult = (deploy: unknown) => ({
    api_version: '2.0.0',
    deploy,
    execution_info: null
  });
  const txResult = (deploy: unknown) => ({
    api_version: '2.0.0',
    transaction: { Deploy: deploy },
    execution_info: null
  });
  const flipLastByte = (hex: string) =>
    hex.slice(0, -2) + (hex.endsWith('00') ? '01' : '00');
  const sessionArgs = (deploy: any) => deploy.session.StoredContractByName.args;
  const paymentArgs = (deploy: any) => deploy.payment.ModuleBytes.args;
  const tampered = (deploy: unknown, change: (copy: any) => void) => {
    const copy = structuredClone(deploy) as any;
    change(copy);
    return copy;
  };
  const getDeploy = (deploy: any) =>
    new RpcClient(
      createHandler({ [Method.GetDeploy]: deployResult(deploy) }).handler
    ).getDeploy(deploy.hash);

  it.each(ALL)('%s: the deploy getters return it', async name => {
    const json = nonCanonicalDeploysJson[name];
    const client = new RpcClient(
      createHandler({ [Method.GetDeploy]: deployResult(json) }).handler
    );

    for (const result of [
      await client.getDeploy(json.hash),
      await client.getDeployFinalizedApproval(json.hash)
    ]) {
      expect(result.deploy.hash.toHex()).to.equal(json.hash);
      expect(result.deploy.approvals).to.have.lengthOf(1);
    }
  });

  it.each(ALL)('%s: the transaction getters return it', async name => {
    const json = nonCanonicalDeploysJson[name];
    const client = new RpcClient(
      createHandler({ [Method.GetTransaction]: txResult(json) }).handler
    );

    for (const result of [
      await client.getTransactionByDeployHash(json.hash),
      await client.getTransactionFinalizedApprovalByDeployHash(json.hash)
    ]) {
      expect(result.transaction.hash.toHex()).to.equal(json.hash);
    }
  });

  it('decodes the arguments of a canonical deploy', async () => {
    const result = await getDeploy(nonCanonicalDeploysJson.canonical);

    expect([
      ...result.deploy.session.storedContractByName!.args.args.keys()
    ]).to.deep.equal(['zz', 'note']);
  });

  it.each(ALL)('%s: rejects tampered argument bytes', async name => {
    const json = tampered(nonCanonicalDeploysJson[name], copy => {
      const arg = sessionArgs(copy)[0][1];
      arg.bytes = flipLastByte(arg.bytes);
    });

    await expect(getDeploy(json)).rejects.toThrow(
      /Invalid deploy hash or body hash/
    );
  });

  it.each([
    [
      'entry point',
      (copy: any) => {
        copy.session.StoredContractByName.entry_point = 'other';
      }
    ],
    [
      'header',
      (copy: any) => {
        copy.header.chain_name = 'casper-test';
      }
    ],
    [
      'payment argument',
      (copy: any) => {
        const arg = paymentArgs(copy)[0][1];
        arg.bytes = flipLastByte(arg.bytes);
      }
    ]
  ])(
    'rejects a tampered %s on a non-canonical deploy',
    async (_name, change) => {
      const json = tampered(
        nonCanonicalDeploysJson.nonAsciiStringFrom5x,
        change
      );

      await expect(getDeploy(json)).rejects.toThrow(
        /Invalid deploy hash or body hash/
      );
    }
  );

  it('rejects a tampered approval on a non-canonical deploy', async () => {
    const json = tampered(
      nonCanonicalDeploysJson.nonAsciiStringFrom5x,
      copy => {
        const approval = copy.approvals[0];
        approval.signature =
          approval.signature.slice(0, -1) +
          (approval.signature.endsWith('0') ? '1' : '0');
      }
    );

    await expect(getDeploy(json)).rejects.toThrow(/Invalid approval signature/);
  });

  it.each(ALL)('%s: rejects approvals that are not a list', async name => {
    const json = tampered(nonCanonicalDeploysJson[name], copy => {
      copy.approvals = 'not-an-array';
    });
    const client = new RpcClient(
      createHandler({
        [Method.GetDeploy]: deployResult(json),
        [Method.GetTransaction]: txResult(json)
      }).handler
    );

    await expect(client.getDeploy(json.hash)).rejects.toThrow();
    await expect(
      client.getTransactionByDeployHash(json.hash)
    ).rejects.toThrow();
  });

  describe.each(['mint2023', 'rebalance2026'] as const)(
    'testnet deploy %s',
    name => {
      const json = testnetNonAsciiDeploysJson[name];

      it('is returned by getDeploy', async () => {
        const result = await getDeploy(json);

        expect(result.deploy.hash.toHex()).to.equal(json.hash);
        expect(result.deploy.approvals).to.have.lengthOf(1);
      });

      it('is rejected with tampered argument bytes', async () => {
        const changed = tampered(json, copy => {
          const arg = copy.session.StoredContractByHash.args[0][1];
          arg.bytes = flipLastByte(arg.bytes);
        });

        await expect(getDeploy(changed)).rejects.toThrow(
          /Invalid deploy hash or body hash/
        );
      });
    }
  );

  it('rejects argument bytes that are not hex', async () => {
    const json = tampered(
      nonCanonicalDeploysJson.nonAsciiStringFrom5x,
      copy => {
        sessionArgs(copy)[0][1].bytes = 'zz';
      }
    );

    await expect(getDeploy(json)).rejects.toThrow();
  });

  it('returns no decoded args for a deploy whose argument cannot be decoded', async () => {
    const result = await getDeploy(
      nonCanonicalDeploysJson.nonAsciiStringFrom5x
    );

    expect(result.deploy.session.storedContractByName!.args).to.equal(
      undefined
    );
  });
});
