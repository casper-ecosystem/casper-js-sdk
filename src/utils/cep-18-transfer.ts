import {
  Args,
  CLValue,
  ContractCallBuilder,
  ContractHash,
  DEFAULT_DEPLOY_TTL,
  Deploy,
  DeployHeader,
  Duration,
  ExecutableDeployItem,
  Key,
  KeyTypeID,
  PublicKey,
  StoredVersionedContractByHash,
  Timestamp,
  Transaction
} from '../types';
import { CasperNetworkName } from '../@types';
import { isCasper2OrLater, parseGasPrice, parsePaymentAmount } from './params';

export interface IMakeCep18TransferDeployParams {
  contractPackageHash: string;
  senderPublicKeyHex: string;
  recipientPublicKeyHex: string;
  transferAmount: string;
  paymentAmount: string;
  chainName?: string;
  ttl?: number;
  timestamp?: string;
  gasPrice?: number;
  /** The package version to call. Omitted calls the latest enabled one. */
  contractVersion?: number;
}

/**
 * This function generates a `Deploy` for transferring CEP-18 from one account to another.
 *
 * @param params - The parameters required to create the CEP-18 transfer deploy.
 * @param params.contractPackageHash - The hash of the contract package to interact with.
 *                              This is a 64-character hexadecimal string representing the contract package.
 * @param params.senderPublicKeyHex - The sender's public key in hexadecimal format.
 * @param params.recipientPublicKeyHex - The recipient's public key in hexadecimal format.
 * @param params.transferAmount - The amount of CSPR to transfer.
 *                                This value must be represented in its smallest unit (motes).
 *                                For example, to transfer 2.5 CSPR, provide the value `2500000000` (2.5 * 10^9 motes).
 * @param params.paymentAmount - The amount of CSPR to pay a network fee.
 *                               This value must be represented in its smallest unit (motes).
 * @param params.chainName - (Optional) The name of the Casper network chain.
 *                           Defaults to `'CasperNetworkName.Mainnet'` if not specified.
 * @param params.ttl - (Optional) The time-to-live (TTL) for the `Deploy` in milliseconds.
 *                      Specifies how long the `Deploy` is valid before it expires.
 *                      Defaults 1800000 (30 minutes)
 * @param params.timestamp - (Optional) The timestamp as a UTC ISO 8601 string, `YYYY-MM-DDTHH:MM:SS[.fff]Z`; any other form throws
 * @param params.contractVersion - (Optional) The package version to call. Omitted calls the latest enabled version.
 *
 * @returns A promise that resolves to the created Deploy instance, ready to be sent to the Casper network.
 *
 * @example
 * ```ts
 * import { makeCsprTransferDeploy } from 'casper-js-sdk';
 *
 * const deploy = await makeCep18TransferDeploy({
 *   contractHash: '0123456789asdfbcdef...',
 *   senderPublicKeyHex: '0123456789asdfbcdef...',
 *   recipientPublicKeyHex: '0123456789abcdef...',
 *   transferAmount: '25000000000', // 25 CEP-18 with 9 decimals
 *   paymentAmount: '3000000000', // 3 CSPR
 * });
 *
 * console.log('Created Deploy:', deploy);
 * ```
 */

export const makeCep18TransferDeploy = ({
  contractPackageHash,
  senderPublicKeyHex,
  recipientPublicKeyHex,
  transferAmount,
  paymentAmount,
  chainName = CasperNetworkName.Mainnet,
  ttl = DEFAULT_DEPLOY_TTL,
  timestamp,
  gasPrice = 1,
  contractVersion
}: IMakeCep18TransferDeployParams): Deploy => {
  parsePaymentAmount(paymentAmount);
  parseGasPrice(gasPrice);

  const senderPublicKey = PublicKey.newPublicKey(senderPublicKeyHex);
  const recipientPublicKey = PublicKey.newPublicKey(recipientPublicKeyHex);

  const session = new ExecutableDeployItem();

  session.storedVersionedContractByHash = new StoredVersionedContractByHash(
    ContractHash.newContract(contractPackageHash),
    'transfer',
    Args.fromMap({
      recipient: CLValue.newCLKey(
        Key.createByType(
          recipientPublicKey.accountHash().toPrefixedString(),
          KeyTypeID.Account
        )
      ),
      amount: CLValue.newCLUInt256(transferAmount)
    }),
    contractVersion
  );

  const payment = ExecutableDeployItem.standardPayment(paymentAmount);

  const deployHeader = DeployHeader.default();
  deployHeader.account = senderPublicKey;
  deployHeader.chainName = chainName;
  deployHeader.ttl = new Duration(ttl);
  deployHeader.gasPrice = gasPrice;

  if (timestamp) {
    deployHeader.timestamp = Timestamp.fromJSON(timestamp);
  }

  return Deploy.makeDeploy(deployHeader, payment, session);
};

interface IMakeCep18TransferTransactionParams extends IMakeCep18TransferDeployParams {
  casperNetworkApiVersion: string;
  /** Pins the protocol major with `contractVersion`; TransactionV1 only, a Deploy cannot carry it. */
  protocolVersionMajor?: number;
}

export const makeCep18TransferTransaction = ({
  contractPackageHash,
  senderPublicKeyHex,
  recipientPublicKeyHex,
  transferAmount,
  paymentAmount,
  chainName = CasperNetworkName.Mainnet,
  ttl = DEFAULT_DEPLOY_TTL,
  timestamp,
  casperNetworkApiVersion,
  gasPrice = 1,
  contractVersion,
  protocolVersionMajor
}: IMakeCep18TransferTransactionParams): Transaction => {
  if (isCasper2OrLater(casperNetworkApiVersion)) {
    let txBuilder = new ContractCallBuilder()
      .byPackageHash(
        contractPackageHash,
        contractVersion,
        protocolVersionMajor ?? null
      )
      .entryPoint('transfer')
      .from(PublicKey.fromHex(senderPublicKeyHex))
      .chainName(chainName)
      .payment(parsePaymentAmount(paymentAmount), parseGasPrice(gasPrice))
      .ttl(ttl)
      .runtimeArgs(
        Args.fromMap({
          recipient: CLValue.newCLKey(
            Key.createByType(
              PublicKey.fromHex(recipientPublicKeyHex)
                .accountHash()
                .toPrefixedString(),
              KeyTypeID.Account
            )
          ),
          amount: CLValue.newCLUInt256(transferAmount)
        })
      );

    if (timestamp) {
      txBuilder = txBuilder.timestamp(Timestamp.fromJSON(timestamp));
    }

    return txBuilder.build();
  } else {
    return Transaction.fromDeploy(
      makeCep18TransferDeploy({
        contractPackageHash,
        senderPublicKeyHex,
        recipientPublicKeyHex,
        transferAmount,
        paymentAmount,
        chainName,
        ttl,
        timestamp,
        gasPrice,
        contractVersion
      })
    );
  }
};
