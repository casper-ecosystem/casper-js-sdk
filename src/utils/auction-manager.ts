import {
  Args,
  CLValue,
  ContractHash,
  DEFAULT_DEPLOY_TTL,
  Deploy,
  DeployHeader,
  Duration,
  ExecutableDeployItem,
  NativeDelegateBuilder,
  NativeRedelegateBuilder,
  NativeUndelegateBuilder,
  PublicKey,
  StoredContractByHash,
  Timestamp,
  Transaction
} from '../types';
import { AuctionManagerEntryPoint, CasperNetworkName } from '../@types';
import { resolveAuctionContractHash } from './auction-contract';
import { isCasper2OrLater, parseGasPrice, parsePaymentAmount } from './params';

export interface IMakeAuctionManagerDeployParams {
  contractEntryPoint:
    | AuctionManagerEntryPoint.delegate
    | AuctionManagerEntryPoint.undelegate
    | AuctionManagerEntryPoint.redelegate;
  delegatorPublicKeyHex: string;
  validatorPublicKeyHex: string;
  newValidatorPublicKeyHex?: string;
  amount: string;
  paymentAmount?: string;
  chainName?: CasperNetworkName;
  ttl?: number;
  contractHash?: string;
  timestamp?: string;
  gasPrice?: number;
}

/**
 * Creates a `Deploy` for the Auction Manager contract.
 *
 * This function generates a `Deploy` that interacts with the Auction Manager
 * contract on the Casper network. It supports operations such as delegation,
 * un-delegation, and validator change management.
 *
 * @param params - The parameters required to create the Auction Manager deploy.
 * @param params.contractEntryPoint - The entry point to invoke in the Auction Manager contract.
 * @param params.delegatorPublicKeyHex - The delegator's public key in hexadecimal format.
 * @param params.validatorPublicKeyHex - The validator's public key in hexadecimal format.
 * @param params.newValidatorPublicKeyHex - (Optional) The new validator's public key in hexadecimal format (used in validator change operations).
 * @param params.amount - The amount of CSPR to delegate/undelegate/redelegate.
 *                        This value must be represented in its smallest unit (motes).
 *                        For example, to transfer 2.5 CSPR, provide the value `2500000000` (2.5 * 10^9 motes).
 * @param params.paymentAmount - The amount of CSPR to pay a network fee.
 *                        This value must be represented in its smallest unit (motes).
 *                        For example, to transfer 2.5 CSPR, provide the value `2500000000` (2.5 * 10^9 motes).
 * @param params.chainName - (Optional) The name of the Casper network chain - {CasperNetworkName}.
 *                           Defaults to `'CasperNetworkName.Mainnet'` if not specified.
 * @param params.ttl - (Optional) The time-to-live (TTL) for the `Deploy` in milliseconds.
 *                      Specifies how long the `Deploy` is valid before it expires.
 *                      Defaults 1800000 (30 minutes)
 * @param params.timestamp - (Optional) The timestamp as a UTC ISO 8601 string, `YYYY-MM-DDTHH:MM:SS[.fff]Z`; any other form throws
 * @param params.contractHash - The auction contract hash. Required for any chain other than
 *                              `'casper'`, `'casper-test'` and `'integration-test'`.
 * @param params.gasPrice - (Optional) Gas price, an integer from 1 to 255. Defaults to 1.
 *
 * @returns A deploy object that can be signed and sent to the network.
 *
 * @throws {Error} Throws an error if required parameters are missing or invalid.
 *
 * @example
 * ```ts
 * import { makeAuctionManagerDeploy, AuctionManagerEntryPoint } from 'casper-js-sdk';
 *
 * const deploy = makeAuctionManagerDeploy({
 *   contractEntryPoint: AuctionManagerEntryPoint.delegate,
 *   delegatorPublicKeyHex: "0123456789abcdef...",
 *   validatorPublicKeyHex: "0123456789awedef...",
 *   amount: "500000000000",
 * });
 * ```
 */
export const makeAuctionManagerDeploy = ({
  delegatorPublicKeyHex,
  validatorPublicKeyHex,
  contractEntryPoint,
  amount,
  paymentAmount = '2500000000',
  chainName = CasperNetworkName.Mainnet,
  newValidatorPublicKeyHex,
  ttl = DEFAULT_DEPLOY_TTL,
  contractHash,
  timestamp,
  gasPrice = 1
}: IMakeAuctionManagerDeployParams) => {
  const delegatorPublicKey = PublicKey.newPublicKey(delegatorPublicKeyHex);
  const validatorPublicKey = PublicKey.newPublicKey(validatorPublicKeyHex);
  const isRedelegate =
    contractEntryPoint === AuctionManagerEntryPoint.redelegate;
  if (isRedelegate && !newValidatorPublicKeyHex) {
    throw new Error('Missing newValidatorPublicKeyHex param');
  }
  const newValidatorValidatorPublicKey =
    isRedelegate && newValidatorPublicKeyHex
      ? PublicKey.newPublicKey(newValidatorPublicKeyHex)
      : null;
  parsePaymentAmount(paymentAmount);
  parseGasPrice(gasPrice);
  const auctionContractHash = resolveAuctionContractHash(
    chainName,
    contractHash
  );

  const session = new ExecutableDeployItem();
  session.storedContractByHash = new StoredContractByHash(
    ContractHash.newContract(auctionContractHash),
    contractEntryPoint,
    Args.fromMap({
      validator: CLValue.newCLPublicKey(validatorPublicKey),
      delegator: CLValue.newCLPublicKey(delegatorPublicKey),
      amount: CLValue.newCLUInt512(amount),
      ...(newValidatorValidatorPublicKey
        ? {
            new_validator: CLValue.newCLPublicKey(
              newValidatorValidatorPublicKey
            )
          }
        : {})
    })
  );

  const payment = ExecutableDeployItem.standardPayment(paymentAmount);

  const deployHeader = DeployHeader.default();
  deployHeader.account = delegatorPublicKey;
  deployHeader.chainName = chainName;
  deployHeader.ttl = new Duration(ttl);
  deployHeader.gasPrice = gasPrice;

  if (timestamp) {
    deployHeader.timestamp = Timestamp.fromJSON(timestamp);
  }

  return Deploy.makeDeploy(deployHeader, payment, session);
};

interface IMakeAuctionManagerTransactionParams extends IMakeAuctionManagerDeployParams {
  casperNetworkApiVersion: string;
}

export const makeAuctionManagerTransaction = ({
  delegatorPublicKeyHex,
  validatorPublicKeyHex,
  contractEntryPoint,
  amount,
  paymentAmount = '2500000000',
  chainName = CasperNetworkName.Mainnet,
  newValidatorPublicKeyHex,
  ttl = DEFAULT_DEPLOY_TTL,
  contractHash,
  timestamp,
  casperNetworkApiVersion,
  gasPrice = 1
}: IMakeAuctionManagerTransactionParams): Transaction => {
  if (isCasper2OrLater(casperNetworkApiVersion)) {
    const payment = parsePaymentAmount(paymentAmount);
    parseGasPrice(gasPrice);

    switch (contractEntryPoint) {
      case AuctionManagerEntryPoint.delegate: {
        let txBuilder = new NativeDelegateBuilder()
          .validator(PublicKey.fromHex(validatorPublicKeyHex))
          .from(PublicKey.fromHex(delegatorPublicKeyHex))
          .amount(amount)
          .chainName(chainName)
          .payment(payment, gasPrice)
          .ttl(ttl);

        if (timestamp) {
          txBuilder = txBuilder.timestamp(Timestamp.fromJSON(timestamp));
        }

        return txBuilder.build();
      }
      case AuctionManagerEntryPoint.undelegate: {
        let txBuilder = new NativeUndelegateBuilder()
          .validator(PublicKey.fromHex(validatorPublicKeyHex))
          .from(PublicKey.fromHex(delegatorPublicKeyHex))
          .amount(amount)
          .chainName(chainName)
          .payment(payment, gasPrice)
          .ttl(ttl);

        if (timestamp) {
          txBuilder = txBuilder.timestamp(Timestamp.fromJSON(timestamp));
        }

        return txBuilder.build();
      }
      case AuctionManagerEntryPoint.redelegate: {
        if (!newValidatorPublicKeyHex) {
          throw new Error('Missing newValidatorPublicKeyHex param');
        }

        let txBuilder = new NativeRedelegateBuilder()
          .validator(PublicKey.fromHex(validatorPublicKeyHex))
          .newValidator(PublicKey.fromHex(newValidatorPublicKeyHex))
          .from(PublicKey.fromHex(delegatorPublicKeyHex))
          .amount(amount)
          .chainName(chainName)
          .payment(payment, gasPrice)
          .ttl(ttl);

        if (timestamp) {
          txBuilder = txBuilder.timestamp(Timestamp.fromJSON(timestamp));
        }

        return txBuilder.build();
      }
    }
  } else {
    return Transaction.fromDeploy(
      makeAuctionManagerDeploy({
        delegatorPublicKeyHex,
        validatorPublicKeyHex,
        contractEntryPoint,
        amount,
        paymentAmount,
        chainName,
        newValidatorPublicKeyHex,
        ttl,
        contractHash,
        timestamp,
        gasPrice
      })
    );
  }
};
