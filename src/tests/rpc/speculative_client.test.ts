import { expect, vi } from 'vitest';

import { SpeculativeClient } from '../../rpc/speculative_client';
import { IHandler } from '../../rpc/client';
import { RpcResponse, SpeculativeExecResult } from '../../rpc/response';
import { BlockIdentifier, Method, RpcRequest } from '../../rpc/request';
import {
  KeyAlgorithm,
  NativeTransferBuilder,
  PrivateKey,
  PublicKey
} from '../../types';
import {
  specExecCep18TransferSuccessV200Json,
  specExecTransferFailureV158Json,
  specExecTransferFailureV200Json,
  specExecTransferSuccessV158Json
} from '../data';

const HASH_HEX = '11'.repeat(32);

const senderKey = PrivateKey.generate(KeyAlgorithm.ED25519);
const target = PublicKey.fromHex(
  '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64'
);

function buildDeploy() {
  const wrapper = new NativeTransferBuilder()
    .from(senderKey.publicKey)
    .target(target)
    .amount('2500000000')
    .chainName('casper-net-1')
    .payment(100_000_000)
    .buildFor1_5();
  const deploy = wrapper.getDeploy()!;
  deploy.sign(senderKey);
  return deploy;
}

function createHandler(respond: (request: RpcRequest) => unknown): {
  handler: IHandler;
  requests: RpcRequest[];
} {
  const requests: RpcRequest[] = [];
  const handler: IHandler = {
    processCall: vi.fn(async (request: RpcRequest) => {
      requests.push(request);
      return respond(request) as RpcResponse;
    })
  };
  return { handler, requests };
}

const v2ExecutionResult = {
  block_hash: HASH_HEX,
  transfers: [],
  limit: 1000,
  consumed: 500,
  cost: 500,
  current_price: 1,
  refund: 0,
  size_estimate: 128,
  effects: []
};

const v1ExecutionResult = {
  Success: {
    cost: '100000000',
    effect: { operations: [], transforms: [] },
    transfers: []
  }
};

describe('SpeculativeClient — request shape', () => {
  it('sends speculative_exec with the marshalled deploy and no block identifier when omitted', async () => {
    const deploy = buildDeploy();
    const { handler, requests } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    await client.speculativeExec('7', deploy);

    expect(requests).to.have.lengthOf(1);
    expect(requests[0].method).to.equal(Method.SpeculativeExec);
    expect(requests[0].id?.toString()).to.equal('7');
    expect(requests[0].params.deploy.hash).to.equal(deploy.hash.toHex());
    expect(requests[0].params.block_identifier).to.be.undefined;
  });

  it('includes a Hash block identifier when one is supplied', async () => {
    const deploy = buildDeploy();
    const { handler, requests } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    await client.speculativeExec('1', deploy, new BlockIdentifier(HASH_HEX));

    expect(requests[0].params.block_identifier).to.deep.equal({
      Hash: HASH_HEX
    });
  });

  it('includes a Height block identifier when one is supplied', async () => {
    const deploy = buildDeploy();
    const { handler, requests } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    await client.speculativeExec(
      '1',
      deploy,
      new BlockIdentifier(undefined, 42)
    );

    expect(requests[0].params.block_identifier).to.deep.equal({ Height: 42 });
  });

  it('leaves the default request id ("1") in place when called with the "0" sentinel', async () => {
    // `RpcRequest.defaultRpcRequest` stamps id "1" before `speculativeExec`
    // looks at `reqID`, and '0' only skips the override — it does not clear it.
    const deploy = buildDeploy();
    const { handler, requests } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    await client.speculativeExec('0', deploy);

    expect(requests[0].id?.toString()).to.equal('1');
  });
});

describe('SpeculativeClient — response parsing', () => {
  it('parses a Casper 2.0 (v2) execution result and unwraps it as typed', async () => {
    const deploy = buildDeploy();
    const { handler } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    const result = await client.speculativeExec('1', deploy);

    expect(result.isV2).to.be.true;
    expect(result.isV1).to.be.false;
    expect(result.blockHash?.toHex()).to.equal(HASH_HEX);
    expect(result.executionResult?.limit).to.equal(1000);
    expect(result.executionResult?.consumed).to.equal(500);
  });

  it('parses a legacy (v1) execution result and unwraps it as typed', async () => {
    const deploy = buildDeploy();
    const { handler } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v1ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    const result = await client.speculativeExec('1', deploy);

    expect(result.isV1).to.be.true;
    expect(result.isV2).to.be.false;
    expect(result.executionResultV1?.success?.cost).to.equal(100000000);
  });

  it('rejects a response whose envelope has a mistyped member', async () => {
    const deploy = buildDeploy();
    const { handler } = createHandler(request => ({
      jsonrpc: 5,
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    await expect(client.speculativeExec('1', deploy)).rejects.toThrow(
      /Error parsing JSON, details/
    );
  });

  it('throws when the handler reports an RPC error', async () => {
    const deploy = buildDeploy();
    const { handler } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      error: { code: -32000, message: 'boom' }
    }));
    const client = new SpeculativeClient(handler);

    await expect(client.speculativeExec('1', deploy)).rejects.toThrow('boom');
  });

  it('throws when the handler returns no response at all', async () => {
    const deploy = buildDeploy();
    const handler: IHandler = {
      processCall: vi.fn(async () => undefined as unknown as RpcResponse)
    };
    const client = new SpeculativeClient(handler);

    await expect(client.speculativeExec('1', deploy)).rejects.toThrow(
      'Handler response is empty'
    );
  });
});

describe('SpeculativeClient — node responses', () => {
  const callWith = (fixture: unknown) => {
    const { handler } = createHandler(() => fixture);
    return new SpeculativeClient(handler).speculativeExec('1', buildDeploy());
  };

  it('parses a 2.0.0 response with messages', async () => {
    const result = await callWith(specExecCep18TransferSuccessV200Json);

    expect(result.isV2).to.be.true;
    expect(result.apiVersion).to.equal('2.0.0');
    expect(result.blockHash?.toHex()).to.equal(
      '2bd86fac7be3623f5a99cb43973eee8da93530c5b14947c4416778413a80a3fa'
    );
    expect(result.executionResult?.limit).to.equal(2500000000);
    expect(result.executionResult?.consumed).to.equal(395091618);
    expect(result.executionResult?.effects).to.have.lengthOf(2);
    expect(result.executionResult?.errorMessage).to.be.null;

    const messages = result.executionResult!.messages;
    expect(messages).to.have.lengthOf(1);
    expect(messages[0].entityAddr.toPrefixedString()).to.equal(
      'entity-contract-eece73f6a210f5d08f8a9da3348ab3c6f65d42eb0df9938f324940fb5422c360'
    );
    expect(messages[0].message.string).to.include('recipient');
    expect(messages[0].topicName).to.equal('events');
    expect(messages[0].topicIndex).to.equal(1);
    expect(messages[0].blockIndex).to.equal(2);
  });

  it('parses a 2.0.0 response carrying an execution error', async () => {
    const result = await callWith(specExecTransferFailureV200Json);

    expect(result.isV2).to.be.true;
    expect(result.executionResult?.errorMessage).to.equal(
      'Mint(InsufficientFunds)'
    );
  });

  it('parses a 1.5 success response', async () => {
    const result = await callWith(specExecTransferSuccessV158Json);

    expect(result.isV1).to.be.true;
    expect(result.apiVersion).to.equal('1.5.0');
    expect(result.blockHash?.toHex()).to.equal(
      '1dd95f1d19fb96ebcbaa377de98cad991b30fce4aa8316eb2af0d7fa1f0276a6'
    );
    const success = result.executionResultV1!.success!;
    expect(success.cost).to.equal(100000000);
    expect(success.effect.transforms).to.have.lengthOf(5);
    expect(success.transfers).to.have.lengthOf(1);
  });

  it('parses a 1.5 failure response', async () => {
    const result = await callWith(specExecTransferFailureV158Json);

    expect(result.isV1).to.be.true;
    expect(result.apiVersion).to.equal('1.5.0');
    expect(result.blockHash?.toHex()).to.equal(
      'eda864c7da3f5765a7027e3aa234b05c4b6c33efae51adacd224dc5f3c1c7958'
    );
    const failure = result.executionResultV1!.failure!;
    expect(failure.errorMessage).to.equal('Insufficient payment');
    expect(failure.cost).to.equal(100000000);
    expect(failure.effect.transforms).to.have.lengthOf(2);
    expect(failure.transfers).to.have.lengthOf(0);
  });
});

describe('SpeculativeClient — envelope', () => {
  it('generates a distinct request id per call when none is supplied', async () => {
    const { handler, requests } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: v2ExecutionResult }
    }));
    const client = new SpeculativeClient(handler);

    await client.speculativeExec('', buildDeploy());
    await client.speculativeExec('', buildDeploy());

    expect(requests[0].id?.toString()).not.to.equal(requests[1].id?.toString());
  });

  describe('response id', () => {
    const mismatched = () =>
      createHandler(() => ({
        jsonrpc: '2.0',
        id: 'other',
        result: { execution_result: v2ExecutionResult }
      })).handler;

    it('accepts a response whose id differs from the request by default', async () => {
      await expect(
        new SpeculativeClient(mismatched()).speculativeExec('7', buildDeploy())
      ).resolves.toBeDefined();
    });

    it('rejects a mismatched id with strictResponseId on the constructor', async () => {
      await expect(
        new SpeculativeClient(mismatched(), {
          strictResponseId: true
        }).speculativeExec('7', buildDeploy())
      ).rejects.toThrow('RPC response id mismatch');
    });

    it('rejects a mismatched id with strictResponseId on the factory', async () => {
      await expect(
        SpeculativeClient.newSpeculativeClient(mismatched(), {
          strictResponseId: true
        }).speculativeExec('7', buildDeploy())
      ).rejects.toThrow('RPC response id mismatch');
    });
  });
});

describe('SpeculativeExecResult.fromJSON — execution_result shapes', () => {
  it('throws on an unknown execution_result', () => {
    expect(() =>
      SpeculativeExecResult.fromJSON({
        result: { api_version: '2', execution_result: { foo: 1 } }
      })
    ).toThrow(/Unknown execution_result format/);
  });

  it('throws when execution_result is absent', () => {
    expect(() =>
      SpeculativeExecResult.fromJSON({ result: { api_version: '2' } })
    ).toThrow(/Unknown execution_result format/);
  });

  it.each([
    ['v2 success', specExecCep18TransferSuccessV200Json],
    ['v2 failure', specExecTransferFailureV200Json],
    ['v1 success', specExecTransferSuccessV158Json],
    ['v1 failure', specExecTransferFailureV158Json]
  ])('still parses the %s fixture', (_name, json) => {
    const result = SpeculativeExecResult.fromJSON(json);

    expect(result.isV1 || result.isV2).to.be.true;
  });
});

describe('SpeculativeClient — execution_result members it cannot represent', () => {
  const unsafeTransfer = {
    Version2: {
      amount: '1',
      transaction_hash: { Version1: HASH_HEX },
      from: {
        AccountHash:
          'account-hash-d9c89d3ef62f1c8c5f951d1e44f136f133b728ae7291ea5d4f36530b6f02a910'
      },
      gas: '0',
      id: '9007199254740993',
      source:
        'uref-b27476d0aa1d55ce26512424b40b093e3057b4d79636f124a3a5e1a9f44733e8-007',
      target:
        'uref-654802c4a00cf5e05ecb5c57a7d7731b1f8fa50036c17b49a4b0a5e71dd35055-004',
      to: 'account-hash-c54c0a2fd689a68dd4114d4852fefa414d24d04f531176729070ca83bd924bea'
    }
  };

  const callWithV2 = (overrides: Record<string, unknown>) => {
    const { handler } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: { execution_result: { ...v2ExecutionResult, ...overrides } }
    }));
    return new SpeculativeClient(handler).speculativeExec('1', buildDeploy());
  };

  it.each([
    ['a limit above 2^53', { limit: '9007199254740993' }],
    ['mistyped effects', { effects: 'x' }]
  ])('rejects a v2 result with %s', async (_name, overrides) => {
    await expect(callWithV2(overrides)).rejects.toThrow();
  });

  it('resolves a v2 result with a transfer id above 2^53', async () => {
    await expect(
      callWithV2({ transfers: [unsafeTransfer] })
    ).resolves.toBeDefined();
  });

  it('rejects a v1 result with a cost above 2^53', async () => {
    const { handler } = createHandler(request => ({
      jsonrpc: '2.0',
      id: request.id?.toJSON(),
      result: {
        execution_result: {
          Success: { ...v1ExecutionResult.Success, cost: '9007199254740993' }
        }
      }
    }));

    await expect(
      new SpeculativeClient(handler).speculativeExec('1', buildDeploy())
    ).rejects.toThrow();
  });
});
