import { BigNumber } from '@ethersproject/bignumber';
import { TypedJSON } from 'typedjson';
import { assert, expect } from 'vitest';

import {
  Duration,
  Timestamp,
  Transaction,
  TransactionV1,
  InitiatorAddr,
  FixedMode,
  PricingMode,
  PaymentLimitedMode,
  KeyAlgorithm,
  PrivateKey,
  PublicKey,
  SessionTarget,
  TransactionRuntime,
  TransactionTarget,
  TransactionEntryPoint,
  TransactionEntryPointEnum,
  TransactionScheduling,
  Args,
  CLValue,
  TransactionV1Payload,
  NativeTransferBuilder,
  Hash,
  TransactionHash,
  ContractHash,
  Deploy,
  ExecutableDeployItem,
  NativeUndelegateBuilder,
  StoredContractByHash
} from '../../types';
import txWithKeys from '../data/transaction/transaction_with_keys.json';

describe('Test Transaction', () => {
  it('TransactionV1.fromJSON rejects a duplicated arg name', () => {
    const pk = PrivateKey.generate(KeyAlgorithm.ED25519).publicKey;
    const tx = new NativeTransferBuilder()
      .from(pk)
      .target(pk)
      .amount('25000000000')
      .chainName('casper-test')
      .payment(100_000_000)
      .build();
    const json: any = TransactionV1.toJSON(tx.getTransactionV1()!);
    const named = json.payload.fields.args.Named;
    named.push(named[0]);

    expect(() => TransactionV1.fromJSON(json)).toThrow(/Duplicate arg name: /);
  });

  it('should create a TransactionV1 with correct payload instance', async () => {
    const keys = PrivateKey.generate(KeyAlgorithm.ED25519);
    const paymentAmount = 20000000000000;

    const pricingMode = new PricingMode();
    const fixedMode = new FixedMode();
    fixedMode.gasPriceTolerance = 3;
    fixedMode.additionalComputationFactor = 1;
    pricingMode.fixed = fixedMode;

    const args = Args.fromMap({
      target: CLValue.newCLPublicKey(
        PublicKey.fromHex(
          '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64'
        )
      ),
      amount: CLValue.newCLUInt512(BigNumber.from(paymentAmount)),
      id: CLValue.newCLOption(CLValue.newCLUint64(3))
    });

    const sessionTarget = new SessionTarget();

    sessionTarget.runtime = TransactionRuntime.vmCasperV1();
    sessionTarget.moduleBytes = Uint8Array.from([1]);
    sessionTarget.isInstallUpgrade = false;

    const transactionTarget = new TransactionTarget(
      undefined,
      undefined,
      sessionTarget
    );
    const scheduling = new TransactionScheduling({});
    const entryPoint = new TransactionEntryPoint(
      TransactionEntryPointEnum.Call
    );

    const transactionPayload = TransactionV1Payload.build({
      initiatorAddr: new InitiatorAddr(keys.publicKey),
      ttl: new Duration(1800000),
      args,
      timestamp: new Timestamp(new Date()),
      entryPoint,
      scheduling,
      transactionTarget,
      chainName: 'casper-net-1',
      pricingMode
    });

    const transaction = TransactionV1.makeTransactionV1(transactionPayload);
    transaction.sign(keys);

    const transactionPaymentAmount = transaction.payload.fields.args.args
      .get('amount')!
      .toString();

    assert.deepEqual(transaction.approvals[0].signer, keys.publicKey);
    expect(transaction.payload).to.deep.equal(transactionPayload);
    assert.deepEqual(parseInt(transactionPaymentAmount, 10), paymentAmount);
    expect(transaction.payload.chainName).to.deep.equal('casper-net-1');
    expect(transaction.payload.fields.target).to.deep.equal(transactionTarget);
    expect(transaction.payload.fields.args).to.deep.equal(args);
    expect(transaction.payload.fields.scheduling).to.deep.equal(scheduling);
    expect(transaction.payload.fields.entryPoint).to.deep.equal(entryPoint);
  });

  describe('signing checks argument public keys', () => {
    const offCurveTarget = () => PublicKey.fromJSON('01' + 'f'.repeat(64));
    const build = (sender: PrivateKey) =>
      new NativeTransferBuilder()
        .from(sender.publicKey)
        .target(offCurveTarget())
        .amount('25000000000')
        .id(1)
        .chainName('casper-net-1')
        .payment(100_000_000)
        .build();

    it('Transaction.sign refuses an off-curve target', () => {
      const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
      const tx = build(sender);
      expect(() => tx.sign(sender)).toThrow(
        'Cannot sign: argument "target" holds a public key that is not a valid curve point'
      );
      expect(tx.approvals).toHaveLength(0);
    });

    it('TransactionV1.sign refuses an off-curve target', () => {
      const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
      const v1 = build(sender).getTransactionV1()!;
      expect(() => v1.sign(sender)).toThrow('argument "target"');
    });
  });

  it('should create native transfer TransactionV1 with builder', async () => {
    const sender = PrivateKey.generate(KeyAlgorithm.ED25519);

    const transaction = new NativeTransferBuilder()
      .from(sender.publicKey)
      .target(
        PublicKey.fromHex(
          '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64'
        )
      )
      .amount('25000000000')
      .id(Date.now())
      .chainName('casper-net-1')
      .payment(100_000_000)
      .build();

    transaction.sign(sender);

    const transactionV1 = transaction.getTransactionV1()!;
    const transactionPaymentAmount = transactionV1.payload.fields.args.args
      .get('amount')!
      .toString();

    assert.deepEqual(transaction.approvals[0].signer, sender.publicKey);
    assert.deepEqual(parseInt(transactionPaymentAmount, 10), 25000000000);
    expect(transactionV1.payload.chainName).to.deep.equal('casper-net-1');

    const txBytes = transaction.toBytes();
    assert.deepEqual(txBytes[0], 0x01);
  });

  it('should parse deploy json', async () => {
    const json = {
      deploy: {
        approvals: [],
        hash: '076E77DE17De7F262c5531017c214afd664D9702D4b5b771996aE4dcAf9C01f9',
        header: {
          account:
            '02024570ae3c361650d5b1Bcd1724a1aF09ffe067d7F69ebd75B567c10c8379a7719',
          timestamp: '2025-01-21T18:07:52.214Z',
          ttl: '30m',
          dependencies: [],
          gas_price: 1,
          body_hash:
            'D52E4B46542D9C83BA6EF894dBA82e475011166A4C5F434b0d99248cfDC9Abc5',
          chain_name: 'casper-test'
        },
        payment: {
          ModuleBytes: {
            module_bytes: '',
            args: [
              [
                'amount',
                {
                  cl_type: 'U512',
                  bytes: '0400943577',
                  parsed: '2000000000'
                }
              ]
            ]
          }
        },
        session: {
          StoredVersionedContractByHash: {
            hash: '6497c59f1bcfBBBC468Dc889dd73dCd542827fb966a24Eb33e4140Ab5BB4aE28',
            version: null,
            entry_point: 'mint',
            args: [
              [
                'recipient',
                {
                  cl_type: 'Key',
                  bytes:
                    '00ABbc44715BA77Ea117f9379A3f5b62879Be71D105b7508b610a676AEf4c3C26a',
                  parsed: {
                    Account:
                      'account-hash-ABBC44715ba77ea117f9379a3f5b62879Be71D105B7508B610a676AeF4C3C26A'
                  }
                }
              ],
              [
                'token_metas',
                {
                  cl_type: {
                    List: {
                      Map: {
                        key: 'String',
                        value: 'String'
                      }
                    }
                  },
                  bytes:
                    '0100000003000000040000006e616d65080000004e6f6f6f6f6f6f6f0b0000006465736372697074696f6e04000000747275650500000061737365745400000068747470733a2f2f697066732d676174657761792e637370722e73747564696f2f697066732f516d5a62714d767a5036706a45415554753135376d5470736e38526b4d637a585a48767a56784454647854436572',
                  parsed: ''
                }
              ]
            ]
          }
        }
      }
    };

    const tx = Transaction.fromJSON(json);
    const deployHash = Hash.fromJSON(json.deploy.hash);

    expect(tx.hash.toHex()).to.equal(
      '076e77de17de7f262c5531017c214afd664d9702d4b5b771996ae4dcaf9c01f9'
    );
    expect(tx.hash.equals(deployHash)).to.equal(true);
    // The reverse direction is the fragile one: reading the argument's private
    // `hashBytes` instead of `getHash()` bypasses `TransactionHash`'s override
    // and answers false here while the comparison above still answers true.
    expect(deployHash.equals(tx.hash)).to.equal(true);

    const txBytes = tx.toBytes();
    assert.deepEqual(txBytes[0], 0x00);
  });
});

// typedjson deserializes `TransactionHash` in Transfer, rpc/response and
// sse/event — always through the argument-less constructor, with the members
// assigned afterwards, so that path needs coverage of its own.
describe('TransactionHash', () => {
  const hex =
    '076e77de17de7f262c5531017c214afd664d9702d4b5b771996ae4dcaf9c01f9';

  it('should round-trip the Deploy variant through typedjson', () => {
    const serializer = new TypedJSON(TransactionHash);
    const parsed = serializer.parse({ Deploy: hex })!;

    expect(parsed.deploy?.toHex()).to.equal(hex);
    expect(parsed.transactionV1).to.be.undefined;
    expect(parsed.toHex()).to.equal(hex);
    expect(serializer.toPlainJson(parsed)).to.deep.equal({ Deploy: hex });
  });

  it('should round-trip the Version1 variant through typedjson', () => {
    const serializer = new TypedJSON(TransactionHash);
    const parsed = serializer.parse({ Version1: hex })!;

    expect(parsed.transactionV1?.toHex()).to.equal(hex);
    expect(parsed.deploy).to.be.undefined;
    expect(parsed.toHex()).to.equal(hex);
    expect(serializer.toPlainJson(parsed)).to.deep.equal({ Version1: hex });
  });

  it('should compare equal to a plain Hash in both directions, however built', () => {
    const hash = Hash.fromHex(hex);
    const fromFactory = TransactionHash.fromDeployHash(hash);
    const fromJson = new TypedJSON(TransactionHash).parse({ Deploy: hex })!;

    for (const transactionHash of [fromFactory, fromJson]) {
      expect(transactionHash.equals(hash)).to.equal(true);
      expect(hash.equals(transactionHash)).to.equal(true);
    }

    const other = Hash.fromHex('bb'.repeat(32));
    expect(other.equals(fromFactory)).to.equal(false);
    expect(fromFactory.equals(other)).to.equal(false);
  });
});

describe('TransactionEntryPoint', () => {
  it('should round-trip the Burn entry point through JSON and bytes', () => {
    const entryPoint = new TransactionEntryPoint(
      TransactionEntryPointEnum.Burn
    );

    expect(entryPoint.tag()).to.equal(12);
    expect(entryPoint.toJSON()).to.equal('Burn');
    expect(TransactionEntryPoint.fromJSON('Burn').type).to.equal(
      TransactionEntryPointEnum.Burn
    );
    expect(TransactionEntryPoint.fromBytes(entryPoint.toBytes()).type).to.equal(
      TransactionEntryPointEnum.Burn
    );
  });

  it('custom entry point round-trips a non-ASCII name', () => {
    const ep = new TransactionEntryPoint(TransactionEntryPointEnum.Custom, 'é');
    const bytes = ep.toBytes();
    expect(Buffer.from(bytes).toString('hex')).toContain('02000000c3a9');
    expect(TransactionEntryPoint.fromBytes(bytes).customEntryPoint).toBe('é');
  });

  it('decodes a node-layout custom entry point from a hex literal', () => {
    // calltable: 2 fields; field 0 = tag 1 (Custom), field 1 = bytesrepr String 'é'
    const hexBytes =
      '02000000' + // field count
      '0000' +
      '00000000' + // field 0 at offset 0
      '0100' +
      '01000000' + // field 1 at offset 1
      '07000000' + // payload size
      '01' + // tag
      '02000000c3a9'; // 'é'
    const ep = TransactionEntryPoint.fromBytes(Buffer.from(hexBytes, 'hex'));
    expect(ep.type).toBe(TransactionEntryPointEnum.Custom);
    expect(ep.customEntryPoint).toBe('é');
  });

  it('rejects trailing bytes after a custom entry point', () => {
    const hexBytes =
      '02000000' + // field count
      '0000' +
      '00000000' + // field 0 at offset 0
      '0100' +
      '01000000' + // field 1 at offset 1
      '08000000' + // payload size
      '01' + // tag
      '02000000c3a9ff'; // 'é' plus one stray byte
    expect(() =>
      TransactionEntryPoint.fromBytes(Buffer.from(hexBytes, 'hex'))
    ).toThrow(
      'TransactionEntryPoint.fromBytes: 1 trailing byte(s) after custom entry point'
    );
  });
});

const v1 = () => structuredClone(txWithKeys) as any;
const fields = (j: any) => j.transaction.Version1.payload.fields;
// The prefix marks a parse-time rejection; validate() re-checks toBytes with the same phrase but no prefix.
const PARSE_REJECTED = /^Serialization error: .*exactly one variant/;

describe('TransactionV1.fromJSON single-variant unions', () => {
  it('parses the unmodified fixture', () => {
    const tx = TransactionV1.fromJSON(v1());
    expect(tx.payload.fields.target.stored?.id.byHash).toBeDefined();
    expect(tx.payload.fields.target.toJSON()).toEqual(fields(v1()).target);
  });

  it.each([
    ['ByPackageHash', { addr: 'cc'.repeat(32), version: null }],
    ['ByPackageName', { name: 'trusted_token', version: null }],
    ['ByName', 'x']
  ])('rejects ByHash together with %s', (key, value) => {
    const j = v1();
    fields(j).target.Stored.id[key] = value;
    expect(() => TransactionV1.fromJSON(j)).toThrow(PARSE_REJECTED);
  });

  it.each([[{}], [{ ByFoo: 'x' }]])('rejects invocation target %j', id => {
    const j = v1();
    fields(j).target.Stored.id = id;
    expect(() => TransactionV1.fromJSON(j)).toThrow(PARSE_REJECTED);
  });

  it.each([['Foo'], [{}]])('rejects target %j', target => {
    const j = v1();
    fields(j).target = target;
    expect(() => TransactionV1.fromJSON(j)).toThrow(PARSE_REJECTED);
  });

  it('rejects Stored together with Session', () => {
    const j = v1();
    fields(j).target.Session = {
      module_bytes: '',
      runtime: 'VmCasperV1',
      is_install_upgrade: false
    };
    expect(() => TransactionV1.fromJSON(j)).toThrow(PARSE_REJECTED);
  });

  it.each([
    ['Fixed', { gas_price_tolerance: 1, additional_computation_factor: 0 }],
    ['Prepaid', { receipt: 'ab'.repeat(32) }]
  ])('rejects PaymentLimited together with %s', (key, value) => {
    const j = v1();
    j.transaction.Version1.payload.pricing_mode[key] = value;
    expect(() => TransactionV1.fromJSON(j)).toThrow(PARSE_REJECTED);
  });

  it.each([[{}], [{ PaymentLimited: null }]])('rejects pricing_mode %j', pm => {
    const j = v1();
    j.transaction.Version1.payload.pricing_mode = pm;
    expect(() => TransactionV1.fromJSON(j)).toThrow(PARSE_REJECTED);
  });
});

describe('TransactionV1.fromJSON timestamp', () => {
  it.each([['1'], ['2026-02-30T00:00:00.000Z'], ['2026-01-01T00:00:00.000']])(
    'rejects payload timestamp %j',
    value => {
      const j = v1();
      j.transaction.Version1.payload.timestamp = value;
      expect(() => TransactionV1.fromJSON(j)).toThrow(
        /Timestamp must be a UTC ISO 8601 string/
      );
    }
  );
});

describe('Transaction custom payment', () => {
  const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
  const validator = PrivateKey.generate(KeyAlgorithm.ED25519);
  const paymentWasm = new Uint8Array(484).fill(7);
  const amountArgs = () =>
    Args.fromMap({ amount: CLValue.newCLUInt512('5000000000') });

  const undelegateDeploy = (payment?: ExecutableDeployItem): Deploy => {
    const base = new NativeUndelegateBuilder()
      .from(sender.publicKey)
      .validator(validator.publicKey)
      .amount('50000000000')
      .chainName('casper-net-1')
      .payment(5_000_000_000)
      .contractHash('cd'.repeat(32))
      .buildFor1_5()
      .getDeploy()!;
    return payment
      ? Deploy.makeDeploy(base.header, payment, base.session)
      : base;
  };
  const wasmPayment = () =>
    ExecutableDeployItem.newModuleBytes(paymentWasm, amountArgs());
  const v1Transfer = () =>
    new NativeTransferBuilder()
      .from(sender.publicKey)
      .target(validator.publicKey)
      .amount('2500000000')
      .id(1)
      .chainName('casper-net-1')
      .payment(100_000_000)
      .build();

  it('reports standard payment on a Deploy and returns its payment item', () => {
    const tx = Transaction.fromDeploy(undelegateDeploy());
    expect(tx.hasCustomPayment()).toBe(false);
    expect(tx.getPayment()!.moduleBytes!.moduleBytes.length).toBe(0);
    expect(tx.getPayment()!.getArgByName('amount')!.toString()).toBe(
      '5000000000'
    );
  });

  it('reports Wasm payment code on a Deploy', () => {
    const tx = Transaction.fromDeploy(undelegateDeploy(wasmPayment()));
    expect(tx.hasCustomPayment()).toBe(true);
    expect(tx.getPayment()!.moduleBytes!.moduleBytes).toEqual(paymentWasm);
  });

  it('reports a stored-contract payment on a Deploy', () => {
    const payment = new ExecutableDeployItem();
    payment.storedContractByHash = new StoredContractByHash(
      ContractHash.newContract('ab'.repeat(32)),
      'pay',
      amountArgs()
    );
    const tx = Transaction.fromDeploy(undelegateDeploy(payment));
    expect(tx.hasCustomPayment()).toBe(true);
    expect(tx.getPayment()!.storedContractByHash!.entryPoint).toBe('pay');
  });

  it('reports custom payment on a Deploy parsed from JSON', () => {
    const tx = Transaction.fromJSON(
      Deploy.toJSON(undelegateDeploy(wasmPayment()))
    );
    expect(tx.hasCustomPayment()).toBe(true);
    expect(tx.getPayment()!.moduleBytes!.moduleBytes).toEqual(paymentWasm);
  });

  it('reads the origin Deploy, not the mutable pricing mode', () => {
    const tx = Transaction.fromDeploy(undelegateDeploy(wasmPayment()));
    tx.pricingMode.paymentLimited!.standardPayment = true;
    expect(tx.hasCustomPayment()).toBe(true);
  });

  it('reports standard payment on a TransactionV1 and no payment item', () => {
    const tx = v1Transfer();
    expect(tx.hasCustomPayment()).toBe(false);
    expect(tx.getPayment()).toBeUndefined();
  });

  it('reports custom payment on a PaymentLimited TransactionV1 without standard payment', () => {
    const payload = v1Transfer().getTransactionV1()!.payload;
    payload.pricingMode.paymentLimited!.standardPayment = false;
    const tx = Transaction.fromJSON(
      TransactionV1.toJSON(TransactionV1.makeTransactionV1(payload))
    );
    expect(tx.hasCustomPayment()).toBe(true);
    expect(tx.getPayment()).toBeUndefined();
  });

  it('reads the origin TransactionV1, not the mutable pricing mode', () => {
    const tx = v1Transfer();
    tx.getTransactionV1()!.payload.pricingMode.paymentLimited!.standardPayment = false;
    const replacement = new PricingMode();
    replacement.paymentLimited = new PaymentLimitedMode();
    replacement.paymentLimited.standardPayment = true;
    tx.pricingMode = replacement;
    expect(tx.hasCustomPayment()).toBe(true);
  });

  it('reports no custom payment on a TransactionV1 that is not PaymentLimited', () => {
    const tx = v1Transfer();
    const pricingMode = tx.getTransactionV1()!.payload.pricingMode;
    pricingMode.paymentLimited = undefined;
    pricingMode.fixed = new FixedMode();
    expect(tx.hasCustomPayment()).toBe(false);
  });

  it('fails validation when a TransactionV1 body is edited under its hash', () => {
    const tx = v1Transfer();
    tx.pricingMode.paymentLimited!.standardPayment = false;
    expect(() => tx.validate()).toThrow('invalid transaction hash');
  });

  it('rejects a TransactionV1 JSON whose standard_payment was flipped under its hash', () => {
    const json: any = TransactionV1.toJSON(v1Transfer().getTransactionV1()!);
    const paymentLimited = json.payload.pricing_mode.PaymentLimited;
    expect(paymentLimited.standard_payment).toBe(true);
    paymentLimited.standard_payment = false;
    expect(() => TransactionV1.fromJSON(json)).toThrow(
      'invalid transaction hash'
    );
  });

  it('still signs a Deploy with custom payment', () => {
    const tx = Transaction.fromDeploy(undelegateDeploy(wasmPayment()));
    tx.sign(sender);
    expect(tx.approvals.length).toBe(1);
    expect(tx.validate()).toBe(true);
  });
});
