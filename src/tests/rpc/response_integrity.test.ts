import { expect, vi } from 'vitest';

import { RpcClient } from '../../rpc/rpc_client';
import { IHandler } from '../../rpc/client';
import { RpcRequest } from '../../rpc/request';
import { RpcResponse } from '../../rpc/response';
import { infoGetDeployJson, nativeBurnTransactionJson } from '../data';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function clientAnswering(result: unknown): RpcClient {
  const handler: IHandler = {
    processCall: vi.fn(
      async (request: RpcRequest) =>
        ({
          version: '2.0',
          id: request.id,
          result
        }) as unknown as RpcResponse
    )
  };
  return new RpcClient(handler);
}

const genuineDeploy = infoGetDeployJson.deploy;
const DEPLOY_HASH = genuineDeploy.hash;
const tamperedDeploy = {
  ...genuineDeploy,
  session: { ModuleBytes: { module_bytes: 'deadbeef', args: [] } }
};

const genuineV1 = nativeBurnTransactionJson.transaction.Version1;
const TX_HASH = genuineV1.hash;
const tamperedV1 = { ...genuineV1, approvals: [] };

describe('RpcClient — a body nesting another body is rejected', () => {
  it.each([
    ['deploy', { ...tamperedDeploy, deploy: genuineDeploy }],
    ['Deploy', { ...tamperedDeploy, Deploy: genuineDeploy }],
    [
      'transaction',
      { ...tamperedDeploy, transaction: { Deploy: genuineDeploy } }
    ]
  ])(
    'getDeploy rejects a deploy carrying a nested %s key',
    async (_key, deploy) => {
      const client = clientAnswering({ api_version: '2.0.0', deploy });

      await expect(client.getDeploy(DEPLOY_HASH)).rejects.toThrow();
    }
  );

  it('getDeploy rejects a deploy member sent as a JSON string', async () => {
    const client = clientAnswering({
      api_version: '2.0.0',
      deploy: JSON.stringify(genuineDeploy)
    });

    await expect(client.getDeploy(DEPLOY_HASH)).rejects.toThrow();
  });

  it('getTransactionByDeployHash rejects a legacy deploy member nesting the genuine one', async () => {
    const client = clientAnswering({
      api_version: '2.0.0',
      deploy: { ...tamperedDeploy, deploy: genuineDeploy }
    });

    await expect(
      client.getTransactionByDeployHash(DEPLOY_HASH)
    ).rejects.toThrow();
  });

  it('getTransactionByDeployHash rejects a wrapped Deploy nesting the genuine one', async () => {
    const client = clientAnswering({
      api_version: '2.0.0',
      transaction: { Deploy: { ...tamperedDeploy, deploy: genuineDeploy } }
    });

    await expect(
      client.getTransactionByDeployHash(DEPLOY_HASH)
    ).rejects.toThrow();
  });

  it.each([
    ['Version1', { ...tamperedV1, Version1: genuineV1 }],
    ['transaction', { ...tamperedV1, transaction: { Version1: genuineV1 } }]
  ])(
    'getTransactionByTransactionHash rejects a Version1 body carrying a nested %s key',
    async (_key, body) => {
      const client = clientAnswering({
        ...clone(nativeBurnTransactionJson),
        transaction: { Version1: body }
      });

      await expect(
        client.getTransactionByTransactionHash(TX_HASH)
      ).rejects.toThrow();
    }
  );

  it('still resolves the genuine wrapped Version1 and Deploy bodies', async () => {
    const tx = await clientAnswering(
      clone(nativeBurnTransactionJson)
    ).getTransactionByTransactionHash(TX_HASH);
    expect(tx.transaction.hash.toHex()).to.equal(TX_HASH);

    const deploy = await clientAnswering({
      api_version: '2.0.0',
      transaction: { Deploy: genuineDeploy }
    }).getTransactionByDeployHash(DEPLOY_HASH);
    expect(deploy.transaction.hash.toHex()).to.equal(DEPLOY_HASH);
  });
});

describe('RpcClient — strict getters reject an execution result they cannot represent', () => {
  it('getTransactionByTransactionHash rejects mistyped execution_result effects', async () => {
    const result = clone(nativeBurnTransactionJson);
    (result.execution_info.execution_result.Version2 as any).effects = 'x';

    await expect(
      clientAnswering(result).getTransactionByTransactionHash(TX_HASH)
    ).rejects.toThrow();
  });

  it('getTransactionByTransactionHash rejects an effect whose key it cannot parse', async () => {
    const result = clone(nativeBurnTransactionJson);
    (result.execution_info.execution_result.Version2 as any).effects.push({
      key: 'futurekind-1111111111111111111111111111111111111111111111111111111111111111',
      kind: 'Identity'
    });

    await expect(
      clientAnswering(result).getTransactionByTransactionHash(TX_HASH)
    ).rejects.toThrow();
  });

  it('getTransactionByTransactionHash rejects an execution_result element of the wrong type', async () => {
    const result = clone(nativeBurnTransactionJson);
    (result.execution_info.execution_result.Version2 as any).effects = [1];

    await expect(
      clientAnswering(result).getTransactionByTransactionHash(TX_HASH)
    ).rejects.toThrow();
  });
});
