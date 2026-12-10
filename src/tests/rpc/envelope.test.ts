import { expect } from 'vitest';
import { TypedJSON } from 'typedjson';

import { RpcClient } from '../../rpc/rpc_client';
import { IHandler } from '../../rpc/client';
import { RpcRequest } from '../../rpc/request';
import { RpcResponse } from '../../rpc/response';
import { HttpError, RpcError } from '../../rpc/error';
import { getStatusJson } from '../data';

function clientWith(respond: (request: RpcRequest) => unknown): {
  client: RpcClient;
  requests: RpcRequest[];
} {
  const requests: RpcRequest[] = [];
  const handler: IHandler = {
    processCall: async (request: RpcRequest) => {
      requests.push(request);
      return respond(request) as RpcResponse;
    }
  };
  return {
    client: new RpcClient(handler, { strictResponseId: true }),
    requests
  };
}

const result = getStatusJson.result;

describe('RpcClient — JSON-RPC envelope', () => {
  it('sends a distinct id on every request', async () => {
    const { client, requests } = clientWith(request => ({
      version: '2.0',
      id: request.id,
      result
    }));

    await client.getStatus();
    await client.getStatus();

    expect(requests[0].id?.toString()).not.to.equal(requests[1].id?.toString());
  });

  it('resolves when a typed mock echoes the request id', async () => {
    const { client } = clientWith(request => ({
      version: '2.0',
      id: request.id,
      result
    }));

    await client.getStatus();
  });

  it('resolves when raw node JSON echoes the id string', async () => {
    const { client } = clientWith(request => ({
      jsonrpc: '2.0',
      id: request.id!.toString(),
      result
    }));

    await client.getStatus();
  });

  const fixedIdHandler = (id: unknown) => {
    const sent: string[] = [];
    const handler: IHandler = {
      processCall: async (request: RpcRequest) => {
        sent.push(String(request.id?.toJSON()));
        return {
          jsonrpc: '2.0',
          id,
          result: { api_version: '2.0.0', peers: [] }
        } as unknown as RpcResponse;
      }
    };
    return { handler, sent };
  };

  it.each([
    ['a string', '1'],
    ['a number', 1]
  ])('accepts a handler that always answers with %s id', async (_name, id) => {
    const { handler, sent } = fixedIdHandler(id);
    const client = new RpcClient(handler);

    await client.getPeers();
    await client.getPeers();
    await client.getPeers();

    expect(new Set(sent).size).to.equal(3);
  });

  it('rejects a mismatched id when strictResponseId is set', async () => {
    const { handler } = fixedIdHandler('not-the-request-id');
    const client = new RpcClient(handler, { strictResponseId: true });

    await expect(client.getPeers()).rejects.toThrow(
      /RPC response id mismatch: sent \d+, got not-the-request-id/
    );
  });

  it.each([
    ['absent', undefined],
    ['null', null]
  ])('accepts an %s id when strictResponseId is set', async (_name, id) => {
    const { handler } = fixedIdHandler(id);

    await expect(
      new RpcClient(handler, { strictResponseId: true }).getPeers()
    ).resolves.toBeDefined();
  });

  it('rejects a wrong jsonrpc version by default', async () => {
    const { handler } = fixedIdHandler('1');
    const bad: IHandler = {
      processCall: async r =>
        ({
          ...(await handler.processCall(r)),
          jsonrpc: '1.0'
        }) as unknown as RpcResponse
    };

    await expect(new RpcClient(bad).getPeers()).rejects.toThrow(
      'RPC response has jsonrpc "1.0", expected 2.0'
    );
  });

  it('accepts a response without an id', async () => {
    const { client } = clientWith(() => ({ jsonrpc: '2.0', result }));

    await client.getStatus();
  });

  it('accepts a response with a null id', async () => {
    const { client } = clientWith(() => ({ jsonrpc: '2.0', id: null, result }));

    await client.getStatus();
  });

  it('rejects a response with jsonrpc 1.0', async () => {
    const { client } = clientWith(request => ({
      jsonrpc: '1.0',
      id: request.id!.toString(),
      result
    }));

    await expect(client.getStatus()).rejects.toThrow('jsonrpc');
  });

  it('accepts a response with only a result', async () => {
    const { client } = clientWith(() => ({ result }));

    await client.getStatus();
  });

  it('keeps id 0 when parsing an RpcResponse', () => {
    const parsed = new TypedJSON(RpcResponse).parse({
      jsonrpc: '2.0',
      id: 0,
      result: {}
    });

    expect(parsed?.id?.toString()).to.equal('0');
  });
});

describe('RpcClient — error mapping', () => {
  const failWith = (error: unknown) => {
    const { client } = clientWith(request => ({
      jsonrpc: '2.0',
      id: request.id!.toString(),
      error
    }));
    return client.getStatus().then(
      () => {
        throw new Error('expected rejection');
      },
      (e: unknown) => e
    );
  };

  it('does not read an RPC error with code 404 as an HTTP not-found', async () => {
    const err = (await failWith({ code: 404, message: 'x' })) as HttpError;

    expect(HttpError.isHttpError(err)).to.be.true;
    expect(err.statusCode).to.equal(404);
    expect(err.isNotFound()).to.be.false;
    expect(err.unwrap()).to.be.instanceOf(RpcError);
    expect(err.unwrap().message).to.equal('x');
  });

  it('still reads an HTTP 404 as not-found', () => {
    expect(new HttpError(404, new Error('Not Found')).isNotFound()).to.be.true;
  });

  it('keeps the RPC code as statusCode', async () => {
    const err = (await failWith({
      code: -32003,
      message: 'No such transaction'
    })) as HttpError;

    expect(HttpError.isHttpError(err)).to.be.true;
    expect(err.statusCode).to.equal(-32003);
  });

  it('rejects a malformed error body with a non-HttpError', async () => {
    const err = (await failWith({ code: 'x' })) as Error;

    expect(err).to.be.instanceOf(Error);
    expect(HttpError.isHttpError(err)).to.be.false;
    expect(err.message).to.match(/malformed/);
  });
});
