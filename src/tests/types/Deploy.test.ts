import { assert, expect } from 'vitest';
import { TypedJSON } from 'typedjson';

import {
  ExecutableDeployItem,
  TransferDeployItem,
  Deploy,
  DeployHeader,
  KeyAlgorithm,
  PrivateKey,
  Duration,
  Timestamp,
  Hash,
  dehumanizerTTL,
  humanizerTTL,
  Args,
  CLValue,
  Key,
  CLValueParser,
  CLTypePublicKey,
  Transaction
} from '../../types';
import { deploysWithFractionalTtlJson, nonCanonicalDeploysJson } from '../data';
import { transactionWithListU8 } from '../data/transaction';

describe('Deploy', () => {
  it('should stringify/parse DeployHeader correctly', async function () {
    const key = PrivateKey.generate(KeyAlgorithm.ED25519);

    const deployHeader = new DeployHeader(
      'test-network',
      Hash.createHashArray(Uint8Array.from(Array(32).fill(2))),
      10,
      new Timestamp(new Date(123456)),
      new Duration(654321),
      key.publicKey,
      new Hash(Uint8Array.from(Array(32).fill(42)))
    );

    const serializer = new TypedJSON(DeployHeader);
    const json = serializer.stringify(deployHeader);
    const deployHeader1 = serializer.parse(json);
    expect(deployHeader1).to.deep.equal(deployHeader);
  });

  it('should allow to extract data from Transfer', async function () {
    const senderKey = PrivateKey.generate(KeyAlgorithm.ED25519);
    const recipientKey = PrivateKey.generate(KeyAlgorithm.ED25519);
    const networkName = 'test-network';
    const paymentAmount = '10000000000000';
    const transferAmount = '10';
    const id = 34;
    const executableDeployItem = new ExecutableDeployItem();

    const deployHeader = new DeployHeader(
      networkName,
      undefined,
      undefined,
      undefined,
      undefined,
      senderKey.publicKey,
      undefined
    );

    executableDeployItem.transfer = TransferDeployItem.newTransfer(
      transferAmount,
      recipientKey.publicKey,
      undefined,
      id
    );

    const payment = ExecutableDeployItem.standardPayment(paymentAmount);
    let deploy = Deploy.makeDeploy(deployHeader, payment, executableDeployItem);
    deploy.sign(senderKey);
    deploy.sign(recipientKey);

    const json = Deploy.toJSON(deploy);

    deploy = Deploy.fromJSON(json);

    const deployPayment = deploy.payment.getArgByName('amount')!.toString();
    const deployTransferAmount = deploy.session
      .getArgByName('amount')!
      .toString();
    const deployId = deploy.session.getArgByName('id')!.toString();

    assert.isTrue(deploy.isTransfer());
    assert.isTrue(deploy.isStandardPayment());
    assert.deepEqual(deploy.header.account, senderKey.publicKey);
    assert.deepEqual(deployPayment, paymentAmount);
    assert.deepEqual(deployPayment, paymentAmount);
    assert.deepEqual(deployTransferAmount, transferAmount);
    assert.deepEqual(
      deploy.session.getArgByName('target')!.publicKey,
      recipientKey.publicKey
    );
    assert.deepEqual(parseInt(deployId, 10), id);
    assert.deepEqual(deploy.approvals[0].signer, senderKey.publicKey);
    assert.deepEqual(deploy.approvals[1].signer, recipientKey.publicKey);
  });

  it('fromJSON rejects a transfer whose non-string arg name encodes as "amount"', () => {
    const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
    const recipient = PrivateKey.generate(KeyAlgorithm.ED25519);
    const session = new ExecutableDeployItem();
    session.transfer = TransferDeployItem.newTransfer(
      '1',
      recipient.publicKey,
      undefined,
      1
    );
    const header = new DeployHeader(
      'test-network',
      undefined,
      undefined,
      undefined,
      undefined,
      sender.publicKey,
      undefined
    );
    const deploy = Deploy.makeDeploy(
      header,
      ExecutableDeployItem.standardPayment('100000000'),
      session
    );
    const json: any = Deploy.toJSON(deploy);

    const amount = (n: number) => CLValueParser.toJSON(CLValue.newCLUInt512(n));
    json.session.Transfer.args = [
      [[97, 109, 111, 117, 110, 116], amount(999)],
      ['amount', amount(1)]
    ];

    expect(() => Deploy.fromJSON(json)).toThrow(
      /Invalid arg name: expected a string/
    );
  });

  it('parses a deploy whose PublicKey arg is not a curve point', () => {
    const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
    const recipient = PrivateKey.generate(KeyAlgorithm.ED25519);
    const session = new ExecutableDeployItem();
    session.transfer = TransferDeployItem.newTransfer(
      '1',
      recipient.publicKey,
      undefined,
      1
    );
    const offCurve = '01' + 'f'.repeat(64);
    session.transfer.args.insert(
      'key',
      CLValueParser.fromJSON({ cl_type: 'PublicKey', bytes: offCurve })
    );
    const header = new DeployHeader(
      'test-network',
      undefined,
      undefined,
      undefined,
      undefined,
      sender.publicKey,
      undefined
    );
    const deploy = Deploy.makeDeploy(
      header,
      ExecutableDeployItem.standardPayment('100000000'),
      session
    );
    const parsed = Deploy.fromJSON(Deploy.toJSON(deploy));
    const arg = parsed.session.transfer!.args.getByName('key');
    expect(arg!.publicKey!.toHex()).toBe(offCurve);
  });

  describe('signing checks argument public keys', () => {
    const offCurve = '01' + 'f'.repeat(64);
    const offCurveKey = () =>
      CLValueParser.fromJSON({ cl_type: 'PublicKey', bytes: offCurve });

    const deployWithArg = (value: CLValue) => {
      const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
      const session = new ExecutableDeployItem();
      session.transfer = TransferDeployItem.newTransfer(
        '1',
        PrivateKey.generate(KeyAlgorithm.ED25519).publicKey,
        undefined,
        1
      );
      session.transfer.args.insert('key', value);
      const header = new DeployHeader(
        'test-network',
        undefined,
        undefined,
        undefined,
        undefined,
        sender.publicKey,
        undefined
      );
      const deploy = Deploy.makeDeploy(
        header,
        ExecutableDeployItem.standardPayment('100000000'),
        session
      );
      return { deploy, sender };
    };

    it('refuses to sign a deploy with an off-curve PublicKey arg', () => {
      const { deploy, sender } = deployWithArg(offCurveKey());
      expect(() => deploy.sign(sender)).toThrow(
        'Cannot sign: argument "key" holds a public key that is not a valid curve point'
      );
      expect(deploy.approvals).toHaveLength(0);
    });

    it('refuses an off-curve key nested in a list', () => {
      const { deploy, sender } = deployWithArg(
        CLValue.newCLList(CLTypePublicKey, [offCurveKey()])
      );
      expect(() => deploy.sign(sender)).toThrow('argument "key"');
    });

    it('refuses through the Transaction wrapper of a deploy', () => {
      const { deploy, sender } = deployWithArg(offCurveKey());
      const tx = Transaction.fromDeploy(deploy);
      expect(() => tx.sign(sender)).toThrow('argument "key"');
    });

    it('signs a deploy whose PublicKey args are valid', () => {
      const { deploy, sender } = deployWithArg(
        CLValue.newCLPublicKey(
          PrivateKey.generate(KeyAlgorithm.SECP256K1).publicKey
        )
      );
      deploy.sign(sender);
      expect(deploy.validate()).toBe(true);
    });
  });

  it('Should convert ms to humanized string', function () {
    const strTtl30m = humanizerTTL(1800000);
    const strTtl45m = humanizerTTL(2700000);
    const strTtl1h = humanizerTTL(3600000);
    const strTtl1h30m = humanizerTTL(5400000);
    const strTtl1day = humanizerTTL(86400000);
    const strTtlCustom = humanizerTTL(86103000);

    expect(strTtl30m).to.be.eq('30m');
    expect(strTtl45m).to.be.eq('45m');
    expect(strTtl1h).to.be.eq('1h');
    expect(strTtl1h30m).to.be.eq('1h 30m');
    expect(strTtl1day).to.be.eq('1day');
    expect(strTtlCustom).to.be.eq('23h 55m 3s');
  });

  it('Should convert humanized string to ms', function () {
    const msTtl30m = dehumanizerTTL('30m');
    const msTtl45m = dehumanizerTTL('45m');
    const msTtl1h = dehumanizerTTL('1h');
    const msTtl1h30m = dehumanizerTTL('1h 30m');
    const msTtl1day = dehumanizerTTL('1day');
    const msTtlCustom = dehumanizerTTL('23h 55m 3s');

    expect(msTtl30m).to.be.eq(1800000);
    expect(msTtl45m).to.be.eq(2700000);
    expect(msTtl1h).to.be.eq(3600000);
    expect(msTtl1h30m).to.be.eq(5400000);
    expect(msTtl1day).to.be.eq(86400000);
    expect(msTtlCustom).to.be.eq(86103000);
  });

  it('Is possible to chain deploys using dependencies', async () => {
    const senderKey = PrivateKey.generate(KeyAlgorithm.ED25519);
    const recipientKey = PrivateKey.generate(KeyAlgorithm.ED25519);
    const networkName = 'test-network';
    const paymentAmount = '10000000000000';
    const transferAmount = '10';
    const transferId = 35;
    const payment = ExecutableDeployItem.standardPayment(paymentAmount);

    const executableDeployItem = new ExecutableDeployItem();

    const deployHeader = new DeployHeader(
      networkName,
      undefined,
      undefined,
      undefined,
      undefined,
      senderKey.publicKey,
      undefined
    );

    executableDeployItem.transfer = TransferDeployItem.newTransfer(
      transferAmount,
      recipientKey.publicKey,
      undefined,
      transferId
    );

    const firstDeploy = Deploy.makeDeploy(
      deployHeader,
      payment,
      executableDeployItem
    );

    // Build second deploy with the first one as a dependency.
    const gasPrice = 1;
    const ttl = 1800000;
    const dependencies = [firstDeploy.hash];
    const secondDeployHeader = new DeployHeader(
      networkName,
      dependencies,
      gasPrice,
      undefined,
      new Duration(ttl),
      senderKey.publicKey
    );

    const secondDeploy = Deploy.makeDeploy(
      secondDeployHeader,
      payment,
      executableDeployItem
    );

    assert.deepEqual(secondDeploy.header.dependencies, [firstDeploy.hash]);
  });

  describe('newTransactionFromDeploy payment amount', () => {
    function deployWithPaymentAmount(amount: CLValue): Deploy {
      const key = PrivateKey.generate(KeyAlgorithm.ED25519);
      const header = new DeployHeader('test-network');
      header.account = key.publicKey;
      const session = new ExecutableDeployItem();
      session.transfer = TransferDeployItem.newTransfer(
        '2500000000',
        PrivateKey.generate(KeyAlgorithm.ED25519).publicKey,
        null,
        1
      );
      const payment = ExecutableDeployItem.newModuleBytes(
        new Uint8Array(),
        Args.fromMap({ amount })
      );
      return Deploy.makeDeploy(header, payment, session);
    }

    it('carries a decimal amount over exactly', () => {
      const tx = Deploy.newTransactionFromDeploy(
        deployWithPaymentAmount(CLValue.newCLUInt512('100000000'))
      );
      expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(100000000);
    });

    it('reads a string amount as 0 instead of its numeric prefix', () => {
      // Custom payment wasm may take an amount of any type, so reading one must not throw.
      const tx = Deploy.newTransactionFromDeploy(
        deployWithPaymentAmount(CLValue.newCLString('5000xyz'))
      );
      expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(0);
    });

    it.each([
      ['U8', CLValue.newCLUint8(50), 50],
      ['U64', CLValue.newCLUint64('5000'), 5000],
      ['U256', CLValue.newCLUInt256('5000'), 5000],
      ['decimal String', CLValue.newCLString('5000'), 5000]
    ])('reads a %s amount', (_name, amount, expected) => {
      const tx = Deploy.newTransactionFromDeploy(
        deployWithPaymentAmount(amount)
      );
      expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(expected);
    });

    it('reads a negative amount as 0', () => {
      const tx = Deploy.newTransactionFromDeploy(
        deployWithPaymentAmount(CLValue.newCLInt64(-5000))
      );
      expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(0);
    });

    it.each([
      ['U512', CLValue.newCLUInt512('9007199254740993')],
      ['decimal String', CLValue.newCLString('9007199254740993')]
    ])(
      'reads a %s amount that a JS number would round as 0',
      (_name, amount) => {
        const tx = Deploy.newTransactionFromDeploy(
          deployWithPaymentAmount(amount)
        );
        expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(0);
      }
    );

    it('reads Number.MAX_SAFE_INTEGER exactly', () => {
      const tx = Deploy.newTransactionFromDeploy(
        deployWithPaymentAmount(
          CLValue.newCLUInt512(String(Number.MAX_SAFE_INTEGER))
        )
      );
      expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(
        Number.MAX_SAFE_INTEGER
      );
    });

    it('parses deploy JSON with an amount a JS number would round through Transaction.fromJSON', () => {
      const deploy = deployWithPaymentAmount(
        CLValue.newCLUInt512('9007199254740993')
      );

      const tx = Transaction.fromJSON(Deploy.toJSON(deploy));

      expect(tx.pricingMode.paymentLimited!.paymentAmount).to.equal(0);
      expect(
        tx.getDeploy()!.payment.getArgByName('amount')!.toString()
      ).to.equal('9007199254740993');
    });
  });

  it('getDeploySizeInBytes matches the serialized deploy', () => {
    const key = PrivateKey.generate(KeyAlgorithm.ED25519);
    const header = new DeployHeader('test-network');
    header.account = key.publicKey;
    const session = new ExecutableDeployItem();
    session.transfer = TransferDeployItem.newTransfer(
      '2500000000',
      PrivateKey.generate(KeyAlgorithm.ED25519).publicKey,
      null,
      1
    );
    const deploy = Deploy.makeDeploy(
      header,
      ExecutableDeployItem.standardPayment('100000000'),
      session
    );
    deploy.sign(key);

    // u32 approval count, then per ed25519 approval: 33-byte signer + 65-byte signature.
    const expected =
      deploy.header.toBytes().length +
      32 +
      deploy.payment.bytes().length +
      deploy.session.bytes().length +
      4 +
      (33 + 65);

    expect(Deploy.getDeploySizeInBytes(deploy)).to.equal(expected);
  });

  const deployJson = (): any => {
    const sender = PrivateKey.generate(KeyAlgorithm.ED25519);
    const recipient = PrivateKey.generate(KeyAlgorithm.ED25519);
    const session = new ExecutableDeployItem();
    session.transfer = TransferDeployItem.newTransfer(
      '1',
      recipient.publicKey,
      undefined,
      1
    );
    const header = new DeployHeader(
      'test-network',
      undefined,
      undefined,
      undefined,
      undefined,
      sender.publicKey,
      undefined
    );
    const deploy = Deploy.makeDeploy(
      header,
      ExecutableDeployItem.standardPayment('100000000'),
      session
    );
    return Deploy.toJSON(deploy);
  };

  it('fromJSON keeps a valid header timestamp', () => {
    const json = deployJson();
    expect(Deploy.fromJSON(json).header.timestamp.toJSON()).toBe(
      json.header.timestamp
    );
  });

  it.each([['1'], ['2026-02-30T00:00:00.000Z'], ['2026-01-01T00:00:00.000']])(
    'fromJSON rejects header timestamp %j',
    value => {
      const json = deployJson();
      json.header.timestamp = value;
      expect(() => Deploy.fromJSON(json)).toThrow(
        /^Serialization error: .*Timestamp must be a UTC ISO 8601 string/
      );
    }
  );

  it('parses a genuine deploy whose List<List<U8>> args hold List<U8> bytes', () => {
    const json = transactionWithListU8.transaction.Deploy;
    const deploy = Deploy.fromJSON(json);
    expect(deploy.hash.toHex()).toBe(json.hash);
  });

  it('still rejects non-canonical argument bytes in caller-supplied JSON', () => {
    const json = nonCanonicalDeploysJson.nonAsciiStringFrom5x;

    expect(() => Deploy.fromJSON(json)).to.throw();
    expect(() => Transaction.fromJSON(json)).to.throw(
      "The JSON can't be parsed as a Transaction."
    );
  });

  it('keeps nonzero BlockGlobal padding in a Key argument through a JSON round trip', () => {
    const keyBytes = `1500${'00'.repeat(30)}01`;
    const { result: key } = Key.fromBytes(
      Uint8Array.from(Buffer.from(keyBytes, 'hex'))
    );
    const payment = ExecutableDeployItem.standardPayment('100000000');
    payment.moduleBytes!.args.insert('key', CLValue.newCLKey(key));
    const header = new DeployHeader('test-network');
    header.account = PrivateKey.generate(KeyAlgorithm.ED25519).publicKey;
    const json: any = Deploy.toJSON(
      Deploy.makeDeploy(header, payment, payment)
    );

    const parsed = Deploy.fromJSON(json);
    const written: any = Deploy.toJSON(parsed);

    expect(parsed.hash.toHex()).toBe(json.hash);
    const [, arg] = written.payment.ModuleBytes.args.find(
      ([name]: [string]) => name === 'key'
    );
    expect(arg.bytes).toBe(keyBytes);
  });
});

describe('TTL with fractional seconds, as 5.x wrote it', () => {
  it.each([
    ['ttl1500ms', 1500],
    ['ttl1800001ms', 1800001],
    ['ttl9015250ms', 9015250]
  ] as const)('loads %s', (name, ms) => {
    const json = deploysWithFractionalTtlJson[name];
    const deploy = Deploy.fromJSON(json);

    expect(deploy.header.ttl.toMilliseconds()).to.equal(ms);
    expect(deploy.hash.toHex()).to.equal(json.hash);
  });

  it('writes the TTL back in whole units and keeps the hash', () => {
    const json = deploysWithFractionalTtlJson.ttl1800001ms;
    const written = Deploy.toJSON(Deploy.fromJSON(json)) as any;

    expect(written.header.ttl).to.equal('30m 1ms');
    expect(written.hash).to.equal(json.hash);
  });
});
