import { TypedJSON } from 'typedjson';

import {
  BlockIdentifier,
  Method,
  RpcRequest,
  SpeculativeExecParams
} from './request';
import { RpcResponse, SpeculativeExecResult } from './response';
import { IHandler, RpcClientOptions } from './client';
import { IDValue } from './id_value';
import { assertResponseEnvelope, nextRequestId } from './envelope';
import { Deploy } from '../types';

/**
 * A client for interacting with the speculative execution endpoint in the Casper Network.
 * This class is responsible for executing speculative transactions on the Casper Network and processing their responses.
 */
export class SpeculativeClient {
  private handler: IHandler;
  private strictResponseId: boolean;

  /**
   * Creates an instance of the `SpeculativeClient`.
   *
   * @param handler The handler used to process RPC requests.
   * @param options Client options, e.g. `strictResponseId`.
   */
  constructor(handler: IHandler, options: RpcClientOptions = {}) {
    this.handler = handler;
    this.strictResponseId = options.strictResponseId === true;
  }

  /**
   * Static method to create a new `SpeculativeClient` instance.
   *
   * @param handler The handler used to process RPC requests.
   * @param options Client options, e.g. `strictResponseId`.
   * @returns A new instance of the `SpeculativeClient`.
   */
  static newSpeculativeClient(
    handler: IHandler,
    options?: RpcClientOptions
  ): SpeculativeClient {
    return new SpeculativeClient(handler, options);
  }

  /**
   * Executes a speculative transaction on the Casper Network.
   *
   * @param reqID The JSON-RPC request id; `''` or `'0'` generates one. A response echoing a different id rejects only with `strictResponseId`.
   * @param deploy The deploy object that represents the transaction to be executed.
   * @param identifier (Optional) The block identifier where the speculative transaction should be executed.
   *
   * @returns A promise that resolves to a `SpeculativeExecResult`, which contains the results of the speculative execution.
   *
   * @throws {Error} If the handler response is empty or if an error occurs while processing the RPC call or parsing the response.
   */
  async speculativeExec(
    reqID: string,
    deploy: Deploy,
    identifier?: BlockIdentifier
  ): Promise<SpeculativeExecResult> {
    const serializer = new TypedJSON(SpeculativeExecParams);
    const speculativeParams = new SpeculativeExecParams(deploy, identifier);

    const request = RpcRequest.defaultRpcRequest(
      Method.SpeculativeExec,
      serializer.toPlainJson(speculativeParams)
    );

    request.id = reqID && reqID !== '0' ? new IDValue(reqID) : nextRequestId();

    const resp = await this.handler.processCall(request);

    if (!resp) {
      throw new Error('Handler response is empty');
    }

    if (resp.error) {
      throw new Error(
        `RPC call failed, details: ${JSON.stringify(resp.error)}`
      );
    }

    let data: RpcResponse | undefined;
    try {
      const responseSerializer = new TypedJSON(RpcResponse, {
        errorHandler: error => {
          throw error;
        }
      });
      data = responseSerializer.parse(resp);

      if (!data) {
        throw new Error(`Error parsing JSON`);
      }
    } catch (error) {
      throw new Error(`Error parsing JSON, details: ${error}`, {
        cause: error
      });
    }

    // After the strict parse, so a mistyped envelope member reports as a parse failure.
    assertResponseEnvelope(data, request.id, this.strictResponseId);

    try {
      return SpeculativeExecResult.fromJSON(data);
    } catch (error) {
      throw new Error(`Error parsing JSON, details: ${error}`, {
        cause: error
      });
    }
  }
}
