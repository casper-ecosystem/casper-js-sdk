import { describe, it, expect } from 'vitest';
import {
  makeCsprTransferDeploy,
  makeCsprTransferTransaction
} from '../../utils/cspr-transfer';
import {
  Args,
  CLValue,
  CLValueParser,
  Deploy,
  Transaction,
  TransactionV1
} from '../../types';

const SENDER_HEX =
  '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64';
const RECIPIENT_HEX =
  '01f0b77e728673aef7f984fd41d38a9424fd1796e07968534625c5b24b997ab34b';

const base = {
  senderPublicKeyHex: SENDER_HEX,
  recipientPublicKeyHex: RECIPIENT_HEX,
  transferAmount: '2500000000'
};

const V2 = '2.0.0';
const V1 = '1.5.6';

const idArg = (tx: Transaction): CLValue | undefined => {
  const deploy = tx.getDeploy();
  const args: Args | undefined = deploy
    ? deploy.session.transfer?.args
    : tx.args;
  return args?.getByName('id');
};

const expectIdSome = (tx: Transaction, expected: string) => {
  const arg = idArg(tx);
  expect(arg).to.exist;
  expect(arg!.option).to.exist;
  expect(arg!.option!.isEmpty()).to.equal(false);
  expect(arg!.option!.inner!.ui64!.toString()).to.equal(expected);
};

const expectIdNone = (tx: Transaction) => {
  const arg = idArg(tx);
  expect(arg).to.exist;
  expect(arg!.option).to.exist;
  expect(arg!.option!.isEmpty()).to.equal(true);
  expect(arg!.option!.inner).to.equal(null);
};

describe('makeCsprTransferTransaction', () => {
  it('keeps memo 0 as Some(0) on 2.x', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      memo: '0',
      casperNetworkApiVersion: V2
    });
    expect(tx.getDeploy()).to.equal(undefined);
    expectIdSome(tx, '0');
  });

  it('keeps memo 0 as Some(0) on the Deploy path', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      memo: '0',
      casperNetworkApiVersion: V1
    });
    expect(tx.getDeploy()).to.exist;
    expectIdSome(tx, '0');
  });

  it('carries a memo above 2^53 exactly on 2.x', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      memo: '9007199254740993',
      casperNetworkApiVersion: V2
    });
    expectIdSome(tx, '9007199254740993');
  });

  it('carries the same u64 on both paths', () => {
    const v2 = makeCsprTransferTransaction({
      ...base,
      memo: '123',
      casperNetworkApiVersion: V2
    });
    const v1 = makeCsprTransferTransaction({
      ...base,
      memo: '123',
      casperNetworkApiVersion: V1
    });
    expectIdSome(v2, '123');
    expectIdSome(v1, '123');
  });

  for (const memo of ['abc', '1e3', '0x10']) {
    for (const version of [V2, V1]) {
      it(`throws on memo "${memo}" for ${version}`, () => {
        expect(() =>
          makeCsprTransferTransaction({
            ...base,
            memo,
            casperNetworkApiVersion: version
          })
        ).to.throw(/memo/);
      });
    }
  }

  it('treats an empty memo as no memo on 2.x', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      memo: '',
      casperNetworkApiVersion: V2
    });
    expect(tx.args.getByName('id')).to.equal(undefined);
  });

  it('treats an empty memo as None on the Deploy path', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      memo: '',
      casperNetworkApiVersion: V1
    });
    expectIdNone(tx);
  });

  it('forwards gasPrice and paymentAmount to the Deploy fallback', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      gasPrice: 3,
      paymentAmount: '777',
      casperNetworkApiVersion: V1
    });
    const deploy = tx.getDeploy()!;
    expect(deploy.header.gasPrice).to.equal(3);
    const amount = deploy.payment.getArgByName('amount');
    expect(amount!.ui512!.toString()).to.equal('777');
  });

  it('puts paymentAmount into the 2.x pricing mode', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      paymentAmount: '777',
      casperNetworkApiVersion: V2
    });
    expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(777);
  });

  for (const paymentAmount of ['', '1e9']) {
    for (const version of [V2, V1]) {
      it(`throws on paymentAmount "${paymentAmount}" for ${version}`, () => {
        expect(() =>
          makeCsprTransferTransaction({
            ...base,
            paymentAmount,
            casperNetworkApiVersion: version
          })
        ).to.throw(/paymentAmount/);
      });
    }
  }

  for (const version of [V2, V1]) {
    it(`throws on gasPrice 256 for ${version}`, () => {
      expect(() =>
        makeCsprTransferTransaction({
          ...base,
          gasPrice: 256,
          casperNetworkApiVersion: version
        })
      ).to.throw(/gasPrice/);
    });
  }

  for (const memo of ['9007199254740993', '18446744073709551615']) {
    it(`encodes memo ${memo} to the same bytes on both paths and through JSON`, () => {
      const idHex = (tx: Transaction) =>
        Buffer.from(CLValueParser.toBytesWithType(idArg(tx)!)).toString('hex');
      const v2 = makeCsprTransferTransaction({
        ...base,
        memo,
        casperNetworkApiVersion: V2
      });
      const v1 = makeCsprTransferTransaction({
        ...base,
        memo,
        casperNetworkApiVersion: V1
      });
      expectIdSome(v1, memo);
      expect(idHex(v1)).to.equal(idHex(v2));

      const v2Back = TransactionV1.fromJSON(
        TransactionV1.toJSON(v2.getTransactionV1()!)
      );
      const v1Back = Deploy.fromJSON(Deploy.toJSON(v1.getDeploy()!));
      expect(idHex(Transaction.fromTransactionV1(v2Back))).to.equal(idHex(v2));
      expect(idHex(Transaction.fromDeploy(v1Back))).to.equal(idHex(v1));
    });
  }

  it('builds a TransactionV1 for a 3.x node', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      casperNetworkApiVersion: '3.0.0'
    });
    expect(tx.getDeploy()).to.equal(undefined);
  });

  it('throws on an unparseable version', () => {
    expect(() =>
      makeCsprTransferTransaction({
        ...base,
        casperNetworkApiVersion: 'latest'
      })
    ).to.throw();
  });

  it('keeps the Deploy defaults', () => {
    const tx = makeCsprTransferTransaction({
      ...base,
      casperNetworkApiVersion: V1
    });
    const deploy = tx.getDeploy()!;
    expect(deploy.header.gasPrice).to.equal(1);
    expect(deploy.payment.getArgByName('amount')!.ui512!.toString()).to.equal(
      '100000000'
    );
  });
});

describe('makeCsprTransferDeploy', () => {
  it('rejects a hex memo', () => {
    expect(() => makeCsprTransferDeploy({ ...base, memo: '0x10' })).to.throw(
      /memo/
    );
  });

  it('rejects a non-decimal paymentAmount', () => {
    expect(() =>
      makeCsprTransferDeploy({ ...base, paymentAmount: '1e9' })
    ).to.throw(/paymentAmount/);
  });
});
