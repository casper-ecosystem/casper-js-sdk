import { describe, it, expect } from 'vitest';
import {
  makeCep18TransferDeploy,
  makeCep18TransferTransaction
} from '../../utils/cep-18-transfer';
import { CasperNetworkName } from '../../@types';

const SENDER_HEX =
  '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64';
const RECIPIENT_HEX =
  '01f0b77e728673aef7f984fd41d38a9424fd1796e07968534625c5b24b997ab34b';
const CONTRACT_PACKAGE_HASH =
  '0101010101010101010101010101010101010101010101010101010101010101';

const timestamp = '2026-01-01T00:00:00.000Z';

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

// Hashes built from these inputs by the builders at origin/dev fbe288b1, before the version parameters existed.
const BASELINE_DEPLOY_HASH =
  '045228ec45e57e2f63bada5fc6658268aea3039332256d133488f002bc1e52bf';
const BASELINE_V1_HASH =
  'eddafe372635b3eeef5cc0a1f91912e943853379a5743d2fceee03699cba35f5';

describe('CEP-18 transfer version pin', () => {
  const pkgTarget = (tx: ReturnType<typeof makeCep18TransferTransaction>) =>
    tx.getTransactionV1()!.payload.fields.target.stored!.id.byPackageHash!;

  it('pins the Deploy to contractVersion', () => {
    const deploy = makeCep18TransferDeploy({ ...params, contractVersion: 3 });

    expect(deploy.session.storedVersionedContractByHash!.version).to.equal(3);
  });

  it('leaves the Deploy version undefined and the hash unchanged when omitted', () => {
    const deploy = makeCep18TransferDeploy({ ...params, timestamp });

    expect(deploy.session.storedVersionedContractByHash!.version).to.equal(
      undefined
    );
    expect(deploy.hash.toHex()).to.equal(BASELINE_DEPLOY_HASH);
  });

  it('pins version and protocol major on the V1 target', () => {
    const target = pkgTarget(
      makeCep18TransferTransaction({
        ...params,
        casperNetworkApiVersion: '2.0.0',
        contractVersion: 3,
        protocolVersionMajor: 2
      })
    );

    expect(target.version).to.equal(3);
    expect(target.protocolVersionMajor).to.equal(2);
  });

  it('pins only the version on the V1 target when no protocol major is given', () => {
    const target = pkgTarget(
      makeCep18TransferTransaction({
        ...params,
        casperNetworkApiVersion: '2.0.0',
        contractVersion: 3
      })
    );

    expect(target.version).to.equal(3);
    expect(target.protocolVersionMajor).to.equal(null);
  });

  it('leaves the V1 target unpinned and the hash unchanged when both are omitted', () => {
    const tx = makeCep18TransferTransaction({
      ...params,
      timestamp,
      casperNetworkApiVersion: '2.0.0'
    });
    const target = pkgTarget(tx);

    expect(target.version).to.equal(undefined);
    expect(target.protocolVersionMajor).to.equal(null);
    expect(tx.hash.toHex()).to.equal(BASELINE_V1_HASH);
  });

  it('carries contractVersion into the fallback Deploy on a 1.x network', () => {
    const tx = makeCep18TransferTransaction({
      ...params,
      casperNetworkApiVersion: '1.5.8',
      contractVersion: 3
    });

    expect(
      tx.getDeploy()!.session.storedVersionedContractByHash!.version
    ).to.equal(3);
  });
});
