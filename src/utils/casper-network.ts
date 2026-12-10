import { BigNumber, BigNumberish } from '@ethersproject/bignumber';

import {
  InfoGetTransactionResult,
  PurseIdentifier,
  PutDeployResult,
  PutTransactionResult,
  RpcClient
} from '../rpc';
// Direct import, not the `../rpc` barrel: pulling `HttpError` in as a runtime
// value through the barrel closes a cycle back through `rpc_client.ts` ->
// `../utils`, a TDZ error under the native-class test transform (CLAUDE.md).
import { HttpError } from '../rpc/error';
import {
  Args,
  CLValue,
  ContractCallBuilder,
  NativeDelegateBuilder,
  NativeRedelegateBuilder,
  NativeTransferBuilder,
  NativeUndelegateBuilder,
  PublicKey,
  SessionBuilder,
  Transaction,
  TransactionHash,
  Hash
} from '../types';
import { ErrorCode } from '../@types';
import { isCasper2OrLater } from './params';

/**
 * `HttpError.statusCode` carries an HTTP status from the transport and a
 * JSON-RPC error code from the client — two numeric namespaces in one field.
 * Narrowing here is what keeps the comparison below meaningful.
 */
function toRpcErrorCode(code: number): ErrorCode | undefined {
  return (Object.values(ErrorCode) as unknown[]).includes(code)
    ? (code as ErrorCode)
    : undefined;
}

export class CasperNetwork {
  private rpcClient: RpcClient;
  private apiVersion: number;

  constructor(rpcClient: RpcClient, apiVersion: number) {
    this.rpcClient = rpcClient;
    if (!Number.isInteger(apiVersion) || apiVersion < 1) {
      throw new RangeError(
        `Invalid apiVersion ${apiVersion}: expected an integer of 1 or more`
      );
    }
    this.apiVersion = apiVersion >= 2 ? 2 : 1;
  }

  public static async create(
    rpcClient: RpcClient,
    apiVersion?: number
  ): Promise<CasperNetwork> {
    let resolvedApiVersion = apiVersion;
    if (resolvedApiVersion === undefined) {
      const status = await rpcClient.getStatus();

      resolvedApiVersion = isCasper2OrLater(status.apiVersion) ? 2 : 1;
    }

    return new CasperNetwork(rpcClient, resolvedApiVersion);
  }

  public createDelegateTransaction(
    delegatorPublicKey: PublicKey,
    validatorPublicKey: PublicKey,
    networkName: string,
    amountMotes: string | BigNumber,
    deployCost: number,
    ttl: number,
    auctionContractHash?: string,
    gasPriceTolerance?: number
  ): Transaction {
    if (this.apiVersion === 2) {
      return new NativeDelegateBuilder()
        .validator(validatorPublicKey)
        .from(delegatorPublicKey)
        .amount(amountMotes)
        .chainName(networkName)
        .payment(deployCost, gasPriceTolerance)
        .ttl(ttl)
        .build();
    }

    if (auctionContractHash) {
      return new ContractCallBuilder()
        .from(delegatorPublicKey)
        .byHash(auctionContractHash)
        .entryPoint('delegate')
        .payment(deployCost, gasPriceTolerance)
        .chainName(networkName)
        .runtimeArgs(
          Args.fromMap({
            validator: CLValue.newCLPublicKey(validatorPublicKey),
            delegator: CLValue.newCLPublicKey(delegatorPublicKey),
            amount: CLValue.newCLUInt512(amountMotes)
          })
        )
        .ttl(ttl)
        .buildFor1_5();
    }

    throw new Error(
      'Auction contract hash is required when creating a transaction on Casper Network 1.5.x'
    );
  }

  public createUndelegateTransaction(
    delegatorPublicKey: PublicKey,
    validatorPublicKey: PublicKey,
    networkName: string,
    amountMotes: string | BigNumber,
    deployCost: number,
    ttl: number,
    auctionContractHash?: string,
    gasPriceTolerance?: number
  ): Transaction {
    if (this.apiVersion === 2) {
      return new NativeUndelegateBuilder()
        .validator(validatorPublicKey)
        .from(delegatorPublicKey)
        .amount(amountMotes)
        .chainName(networkName)
        .payment(deployCost, gasPriceTolerance)
        .ttl(ttl)
        .build();
    }

    if (auctionContractHash) {
      return new ContractCallBuilder()
        .from(delegatorPublicKey)
        .byHash(auctionContractHash)
        .entryPoint('undelegate')
        .chainName(networkName)
        .payment(deployCost, gasPriceTolerance)
        .ttl(ttl)
        .runtimeArgs(
          Args.fromMap({
            validator: CLValue.newCLPublicKey(validatorPublicKey),
            delegator: CLValue.newCLPublicKey(delegatorPublicKey),
            amount: CLValue.newCLUInt512(amountMotes)
          })
        )
        .buildFor1_5();
    }

    throw new Error(
      'Auction contract hash is required when creating a transaction on Casper Network 1.5.x'
    );
  }

  public createRedelegateTransaction(
    delegatorPublicKey: PublicKey,
    validatorPublicKey: PublicKey,
    newValidatorPublicKey: PublicKey,
    networkName: string,
    amountMotes: string | BigNumber,
    deployCost: number,
    ttl: number,
    auctionContractHash?: string,
    gasPriceTolerance?: number
  ): Transaction {
    if (this.apiVersion === 2) {
      return new NativeRedelegateBuilder()
        .validator(validatorPublicKey)
        .newValidator(newValidatorPublicKey)
        .from(delegatorPublicKey)
        .amount(amountMotes)
        .chainName(networkName)
        .payment(deployCost, gasPriceTolerance)
        .ttl(ttl)
        .build();
    }

    if (auctionContractHash) {
      return new ContractCallBuilder()
        .from(delegatorPublicKey)
        .byHash(auctionContractHash)
        .entryPoint('redelegate')
        .chainName(networkName)
        .payment(deployCost, gasPriceTolerance)
        .runtimeArgs(
          Args.fromMap({
            validator: CLValue.newCLPublicKey(validatorPublicKey),
            delegator: CLValue.newCLPublicKey(delegatorPublicKey),
            amount: CLValue.newCLUInt512(amountMotes),
            ...(newValidatorPublicKey
              ? {
                  new_validator: CLValue.newCLPublicKey(newValidatorPublicKey)
                }
              : {})
          })
        )
        .ttl(ttl)
        .buildFor1_5();
    }

    throw new Error(
      'Auction contract hash is required when creating a transaction on Casper Network 1.5.x'
    );
  }

  public createTransferTransaction(
    senderPublicKey: PublicKey,
    recipientPublicKey: PublicKey,
    networkName: string,
    amountMotes: string,
    deployCost: number,
    ttl: number,
    id?: BigNumberish,
    gasPriceTolerance?: number
  ): Transaction {
    let transferBuilder = new NativeTransferBuilder()
      .from(senderPublicKey)
      .target(recipientPublicKey)
      .amount(amountMotes)
      .chainName(networkName)
      .payment(deployCost, gasPriceTolerance)
      .ttl(ttl);
    if (id !== undefined) {
      transferBuilder = transferBuilder.id(id);
    }
    if (this.apiVersion === 2) {
      return transferBuilder.build();
    }

    return transferBuilder.buildFor1_5();
  }

  public createContractCallTransaction(
    senderPublicKey: PublicKey,
    contractHash: string,
    entryPoint: string,
    networkName: string,
    deployCost: number,
    ttl: number,
    args: Args,
    gasPriceTolerance?: number
  ): Transaction {
    const contractCall = new ContractCallBuilder()
      .byHash(contractHash)
      .from(senderPublicKey)
      .entryPoint(entryPoint)
      .chainName(networkName)
      .runtimeArgs(args)
      .ttl(ttl)
      .payment(deployCost, gasPriceTolerance);

    if (this.apiVersion === 2) {
      return contractCall.build();
    }

    return contractCall.buildFor1_5();
  }

  public createContractPackageCallTransaction(
    senderPublicKey: PublicKey,
    contractPackageHash: string,
    entryPoint: string,
    networkName: string,
    deployCost: number,
    args: Args,
    ttl: number,
    contractVersion?: number,
    gasPriceTolerance?: number
  ): Transaction {
    const contractCall = new ContractCallBuilder()
      .byPackageHash(contractPackageHash, contractVersion)
      .from(senderPublicKey)
      .entryPoint(entryPoint)
      .chainName(networkName)
      .runtimeArgs(args)
      .ttl(ttl)
      .payment(deployCost, gasPriceTolerance);

    if (this.apiVersion === 2) {
      return contractCall.build();
    }

    return contractCall.buildFor1_5();
  }

  public createSessionWasmTransaction(
    senderPublicKey: PublicKey,
    networkName: string,
    deployCost: number,
    ttl: number,
    bytes: Uint8Array,
    args: Args,
    gasPriceTolerance?: number
  ): Transaction {
    const sessionWasm = new SessionBuilder()
      .from(senderPublicKey)
      .chainName(networkName)
      .payment(deployCost, gasPriceTolerance)
      .ttl(ttl)
      .wasm(bytes)
      .runtimeArgs(args);

    if (this.apiVersion === 2) {
      return sessionWasm.build();
    }

    return sessionWasm.buildFor1_5();
  }

  public async putTransaction(
    transaction: Transaction
  ): Promise<PutTransactionResult | PutDeployResult> {
    if (this.apiVersion === 2) {
      return await this.rpcClient.putTransaction(transaction);
    }

    const deploy = transaction.getDeploy();
    if (deploy) {
      return await this.rpcClient.putDeploy(deploy);
    }

    throw new Error(
      'Legacy deploy transaction is required when submitting to Casper Network 1.5'
    );
  }

  public async getTransaction(
    hash: TransactionHash | Hash | string
  ): Promise<InfoGetTransactionResult> {
    const resolvedHash = typeof hash === 'string' ? Hash.fromHex(hash) : hash;

    if (this.apiVersion === 2) {
      return await this.getTransactionOnCasper2x(resolvedHash);
    }

    return await this.getTransactionOnCasper1x(resolvedHash);
  }

  private async getTransactionOnCasper2x(
    hash: TransactionHash | Hash
  ): Promise<InfoGetTransactionResult> {
    if (hash instanceof TransactionHash) {
      if (hash.transactionV1) {
        return await this.rpcClient.getTransactionByTransactionHash(
          hash.transactionV1.toHex()
        );
      }
      if (hash.deploy) {
        return await this.rpcClient.getTransactionByDeployHash(
          hash.deploy.toHex()
        );
      }
    }

    /**
     * For unknown hash types, try fetching by transaction hash first, then fallback to deploy hash
     */
    try {
      return await this.rpcClient.getTransactionByTransactionHash(hash.toHex());
    } catch (error) {
      // Structural guard rather than `instanceof`: it still matches when a
      // bundle ends up with two copies of the class.
      if (
        HttpError.isHttpError(error) &&
        toRpcErrorCode(error.statusCode) === ErrorCode.NoSuchTransaction
      ) {
        return await this.rpcClient.getTransactionByDeployHash(hash.toHex());
      }
      throw error;
    }
  }

  private async getTransactionOnCasper1x(
    hash: TransactionHash | Hash
  ): Promise<InfoGetTransactionResult> {
    const getDeployResult = await this.rpcClient.getDeploy(hash.toHex());
    return getDeployResult.toInfoGetTransactionResult();
  }

  public async queryLatestBalance(identifier: PurseIdentifier) {
    if (this.apiVersion === 2) {
      return await this.rpcClient.queryLatestBalance(identifier);
    }

    const purseUref = identifier?.purseUref;
    if (!purseUref) {
      throw new Error(
        'queryLatestBalance on Casper 1.x supports only a purse URef identifier'
      );
    }

    const balance = await this.rpcClient.getLatestBalance(
      purseUref.toPrefixedString()
    );
    return balance?.toQueryBalanceResult();
  }
}
