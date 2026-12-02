import { describe, expect, it } from 'vitest';
import {
  makeAuctionManagerDeploy,
  makeAuctionManagerTransaction
} from '../../utils';
import { AuctionManagerEntryPoint, CasperNetworkName } from '../../@types';

const PK_HEX =
  '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64';
const { delegate, undelegate, redelegate } = AuctionManagerEntryPoint;

const base = {
  amount: '100000000000',
  chainName: CasperNetworkName.Mainnet,
  delegatorPublicKeyHex: PK_HEX,
  validatorPublicKeyHex: PK_HEX
};

const deployArgs = (
  entryPoint: typeof delegate | typeof undelegate | typeof redelegate,
  extra: { newValidatorPublicKeyHex?: string } = {}
) =>
  makeAuctionManagerDeploy({
    ...base,
    contractEntryPoint: entryPoint,
    ...extra
  }).session.storedContractByHash!.args;

describe('makeAuctionManagerDeploy', () => {
  it('throws for redelegate without a new validator', () => {
    expect(() =>
      makeAuctionManagerDeploy({ ...base, contractEntryPoint: redelegate })
    ).toThrow('Missing newValidatorPublicKeyHex param');
  });

  it('includes new_validator for redelegate', () => {
    const args = deployArgs(redelegate, { newValidatorPublicKeyHex: PK_HEX });
    expect(args.args.has('new_validator')).toBe(true);
  });

  it.each([delegate, undelegate] as const)(
    'omits new_validator for %s even when one is passed',
    entryPoint => {
      const args = deployArgs(entryPoint, {
        newValidatorPublicKeyHex: PK_HEX
      });
      expect(args.args.has('new_validator')).toBe(false);
    }
  );

  it('throws for an invalid paymentAmount', () => {
    expect(() =>
      makeAuctionManagerDeploy({
        ...base,
        contractEntryPoint: delegate,
        paymentAmount: ''
      })
    ).toThrow(/paymentAmount/);
  });

  it('throws for a chain with no known auction hash', () => {
    expect(() =>
      makeAuctionManagerDeploy({
        ...base,
        chainName: CasperNetworkName.DevNet,
        contractEntryPoint: delegate
      })
    ).toThrow();
  });
});

describe('makeAuctionManagerTransaction', () => {
  it('throws on the fallback path for redelegate without a new validator', () => {
    expect(() =>
      makeAuctionManagerTransaction({
        ...base,
        contractEntryPoint: redelegate,
        casperNetworkApiVersion: '1.5.6'
      })
    ).toThrow('Missing newValidatorPublicKeyHex param');
  });

  it('forwards gasPrice on the fallback path', () => {
    const tx = makeAuctionManagerTransaction({
      ...base,
      contractEntryPoint: delegate,
      casperNetworkApiVersion: '1.5.6',
      gasPrice: 3
    });
    expect(tx.getDeploy()!.header.gasPrice).toBe(3);
  });

  it.each([delegate, undelegate, redelegate] as const)(
    'parses paymentAmount to a number on 2.x for %s',
    entryPoint => {
      const tx = makeAuctionManagerTransaction({
        ...base,
        contractEntryPoint: entryPoint,
        newValidatorPublicKeyHex: PK_HEX,
        paymentAmount: '2500000000',
        casperNetworkApiVersion: '2.0.0'
      });
      expect(
        tx.getTransactionV1()!.payload.pricingMode.paymentLimited?.paymentAmount
      ).toBe(2500000000);
    }
  );

  it.each(['1.5.6', '2.0.0'])(
    'throws for an empty paymentAmount on %s',
    version => {
      expect(() =>
        makeAuctionManagerTransaction({
          ...base,
          contractEntryPoint: delegate,
          paymentAmount: '',
          casperNetworkApiVersion: version
        })
      ).toThrow(/paymentAmount/);
    }
  );

  it('builds a TransactionV1 for 3.x', () => {
    const tx = makeAuctionManagerTransaction({
      ...base,
      contractEntryPoint: delegate,
      casperNetworkApiVersion: '3.0.0'
    });
    expect(tx.getTransactionV1()).toBeDefined();
    expect(tx.getDeploy()).toBeUndefined();
  });
});
