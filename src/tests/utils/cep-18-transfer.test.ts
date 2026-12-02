import { describe, it, expect } from 'vitest';
import { makeCep18TransferTransaction } from '../../utils/cep-18-transfer';
import { CasperNetworkName } from '../../@types';

const SENDER_HEX =
  '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64';
const RECIPIENT_HEX =
  '01f0b77e728673aef7f984fd41d38a9424fd1796e07968534625c5b24b997ab34b';
const CONTRACT_PACKAGE_HASH =
  '0101010101010101010101010101010101010101010101010101010101010101';

const params = {
  contractPackageHash: CONTRACT_PACKAGE_HASH,
  senderPublicKeyHex: SENDER_HEX,
  recipientPublicKeyHex: RECIPIENT_HEX,
  transferAmount: '25000000000',
  paymentAmount: '3000000000',
  chainName: CasperNetworkName.Testnet
};

describe('makeCep18TransferTransaction', () => {
  it('forwards gasPrice to the Deploy header on the legacy path', () => {
    const tx = makeCep18TransferTransaction({
      ...params,
      gasPrice: 3,
      casperNetworkApiVersion: '1.5.6'
    });

    expect(tx.getDeploy()!.header.gasPrice).to.equal(3);
  });

  it('carries paymentAmount as a number on the 2.x path', () => {
    const tx = makeCep18TransferTransaction({
      ...params,
      casperNetworkApiVersion: '2.0.0'
    });

    expect(tx.getTransactionV1()).to.exist;
    expect(tx.getTransactionV1()!.payload.pricingMode.paymentLimited).to.exist;
    expect(
      tx.getTransactionV1()!.payload.pricingMode.paymentLimited!.paymentAmount
    ).to.equal(3000000000);
  });

  for (const version of ['1.5.6', '2.0.0']) {
    for (const bad of ['', '1e9']) {
      it(`rejects paymentAmount "${bad}" on ${version}`, () => {
        expect(() =>
          makeCep18TransferTransaction({
            ...params,
            paymentAmount: bad,
            casperNetworkApiVersion: version
          })
        ).to.throw('paymentAmount');
      });
    }
  }

  for (const version of ['1.5.6', '2.0.0']) {
    it(`rejects gasPrice 256 on ${version}`, () => {
      expect(() =>
        makeCep18TransferTransaction({
          ...params,
          gasPrice: 256,
          casperNetworkApiVersion: version
        })
      ).to.throw(/gasPrice/);
    });
  }

  it('builds a TransactionV1 for a 3.x network', () => {
    const tx = makeCep18TransferTransaction({
      ...params,
      casperNetworkApiVersion: '3.0.0'
    });

    expect(tx.getTransactionV1()).to.exist;
    expect(tx.getDeploy()).to.be.undefined;
  });
});
