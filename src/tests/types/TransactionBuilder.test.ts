import { expect } from 'vitest';
import { BigNumber } from '@ethersproject/bignumber';
import { TypedJSON } from 'typedjson';
import {
  makeAuctionManagerDeploy,
  makeCep18TransferDeploy,
  makeCsprTransferDeploy
} from '../../utils';
import {
  Args,
  CLValue,
  Key,
  KeyTypeID,
  PublicKey,
  PrivateKey,
  KeyAlgorithm,
  ContractCallBuilder,
  NativeActivateBidBuilder,
  NativeAddBidBuilder,
  NativeBurnBuilder,
  NativeDelegateBuilder,
  NativeRedelegateBuilder,
  NativeUndelegateBuilder,
  NativeWithdrawBidBuilder,
  NativeTransferBuilder,
  SessionBuilder,
  TransactionEntryPointEnum,
  TransactionV1,
  URef
} from '../../types';
import { AuctionManagerEntryPoint, CasperNetworkName } from '../../@types';

const PK_HEX =
  '0202f5a92ab6da536e7b1a351406f3744224bec85d7acbab1497b65de48a1a707b64';
const PK = PublicKey.fromHex(PK_HEX);
const PK_ACCOUNT_KEY = Key.createByType(
  PK.accountHash().toPrefixedString(),
  KeyTypeID.Account
);
const CEP18_PKG =
  'f5e3729b502597fdd7be9ecedb6f73e4530f5e8a4c809f269d757677cbe49b78';

const expectBytesEqual = (a: Uint8Array, b: Uint8Array) =>
  expect(Array.from(a)).to.deep.equal(Array.from(b));

describe('TransactionBuilder', () => {
  describe('NativeTransferBuilder', () => {
    it('creates native CSPR transfer deploy', () => {
      const tx = new NativeTransferBuilder()
        .from(PK)
        .target(PK)
        .amount('25000000000')
        .chainName(CasperNetworkName.Mainnet)
        .payment(100_500_000)
        .buildFor1_5();

      const deploy = makeCsprTransferDeploy({
        chainName: CasperNetworkName.Mainnet,
        recipientPublicKeyHex: PK_HEX,
        senderPublicKeyHex: PK_HEX,
        transferAmount: '25000000000'
      });

      const built = tx.getDeploy();
      expect(built, 'deploy should be built').to.exist;

      const amt = built!.payment.getArgs().getByName('amount')!.ui512!;
      expect(amt.toString()).to.equal('100500000');

      expectBytesEqual(deploy.session.bytes(), built!.session.bytes());
    });
  });

  describe('ContractCallBuilder - CEP18', () => {
    it('creates CEP-18 transfer deploy', () => {
      const tx = new ContractCallBuilder()
        .from(PK)
        .byPackageHash(CEP18_PKG)
        .entryPoint('transfer')
        .runtimeArgs(
          Args.fromMap({
            recipient: CLValue.newCLKey(PK_ACCOUNT_KEY),
            amount: CLValue.newCLUInt256('1000000000')
          })
        )
        .payment(2_000_000_000)
        .chainName(CasperNetworkName.Mainnet)
        .buildFor1_5();

      const deploy = makeCep18TransferDeploy({
        chainName: CasperNetworkName.Mainnet,
        contractPackageHash: CEP18_PKG,
        paymentAmount: '2000000000',
        recipientPublicKeyHex: PK_HEX,
        senderPublicKeyHex: PK_HEX,
        transferAmount: '1000000000'
      });

      const built = tx.getDeploy();
      expect(built).to.exist;
      expectBytesEqual(deploy.session.bytes(), built!.session.bytes());
    });
  });

  describe('NativeDelegateBuilder', () => {
    it('creates auction delegation deploy', () => {
      const tx = new NativeDelegateBuilder()
        .from(PK)
        .validator(PK)
        .amount('100000000000')
        .payment(2_000_000_000)
        .chainName(CasperNetworkName.Mainnet)
        .buildFor1_5();

      const deploy = makeAuctionManagerDeploy({
        amount: '100000000000',
        chainName: CasperNetworkName.Mainnet,
        contractEntryPoint: AuctionManagerEntryPoint.delegate,
        delegatorPublicKeyHex: PK_HEX,
        paymentAmount: '2000000000',
        validatorPublicKeyHex: PK_HEX
      });

      const built = tx.getDeploy();
      expect(built).to.exist;
      expectBytesEqual(deploy.session.bytes(), built!.session.bytes());
    });
  });

  describe('NativeBurnBuilder', () => {
    const SOURCE_UREF =
      'uref-5d7b1b23197cda53dec593caf30836a5740afa2279b356fae74bf1bdc2b2e725-000';

    it('creates a native burn transaction with a source purse', () => {
      const tx = new NativeBurnBuilder()
        .from(PK)
        .source(URef.fromString(SOURCE_UREF))
        .amount('3000000000')
        .chainName(CasperNetworkName.Testnet)
        .payment(2_500_000_000)
        .build();

      expect(tx.entryPoint.type).to.equal(TransactionEntryPointEnum.Burn);
      expect(tx.target.native).to.exist;
      expect(Array.from(tx.args.args.keys())).to.deep.equal([
        'source',
        'amount'
      ]);
      expect(tx.args.getByName('source')!.uref!.toPrefixedString()).to.equal(
        SOURCE_UREF
      );
      expect(tx.args.getByName('amount')!.toString()).to.equal('3000000000');
    });

    it('omits the source arg when no purse is set', () => {
      const tx = new NativeBurnBuilder()
        .from(PK)
        .amount('3000000000')
        .chainName(CasperNetworkName.Testnet)
        .payment(2_500_000_000)
        .build();

      expect(Array.from(tx.args.args.keys())).to.deep.equal(['amount']);
    });
  });

  describe('SessionBuilder', () => {
    it('sets gas price to deploy header', () => {
      const tx = new SessionBuilder()
        .from(PK)
        .installOrUpgrade()
        .runtimeArgs(
          Args.fromMap({
            recipient: CLValue.newCLKey(PK_ACCOUNT_KEY),
            amount: CLValue.newCLUInt256('1000000000')
          })
        )
        .wasm(new Uint8Array())
        .payment(2_000_000_000, 2)
        .chainName(CasperNetworkName.Mainnet)
        .buildFor1_5();

      const deploy = tx.getDeploy();
      expect(deploy).to.exist;
      expect(deploy!.header.gasPrice).to.equal(2);
      expect(deploy!.header.chainName).to.equal(CasperNetworkName.Mainnet);
      expect(deploy!.header?.account?.toHex()).to.equal(PK.toHex());
    });
  });

  describe('ProtocolVersionMajor', () => {
    it('ByPackageHashNoVersionTest', async () => {
      const testKey = PrivateKey.generate(KeyAlgorithm.SECP256K1);
      const runtimeArgs = Args.fromMap({});

      const transaction = new ContractCallBuilder()
        .from(testKey.publicKey)
        .payment(2_500_000_000, 2)
        .chainName('chain_name')
        .byPackageHash(
          '0101010101010101010101010101010101010101010101010101010101010101'
        )
        .entryPoint('counter_inc')
        .runtimeArgs(runtimeArgs)
        .build();

      const txv1 = transaction.getTransactionV1();
      expect(txv1).to.exist;
      const target = txv1!.payload.fields.target.stored;
      expect(target).to.exist;
      const invocationTarget = target!.id.byPackageHash;
      expect(invocationTarget).to.exist;
      expect(invocationTarget!.addr.toHex()).to.equal(
        '0101010101010101010101010101010101010101010101010101010101010101'
      );
      expect(invocationTarget!.version).to.be.undefined;
      expect(invocationTarget!.protocolVersionMajor).to.be.null;
    });

    it('ByPackageHashWithVersionTest', async () => {
      const testKey = PrivateKey.generate(KeyAlgorithm.SECP256K1);
      const runtimeArgs = Args.fromMap({});

      const transaction = new ContractCallBuilder()
        .from(testKey.publicKey)
        .payment(2_500_000_000, 2)
        .chainName('chain_name')
        .byPackageHash(
          '0101010101010101010101010101010101010101010101010101010101010101',
          undefined,
          2
        )
        .entryPoint('counter_inc')
        .runtimeArgs(runtimeArgs)
        .build();

      const txv1 = transaction.getTransactionV1();
      expect(txv1).to.exist;
      const target = txv1!.payload.fields.target.stored;
      expect(target).to.exist;
      const invocationTarget = target!.id.byPackageHash;
      expect(invocationTarget).to.exist;
      expect(invocationTarget!.addr.toHex()).to.equal(
        '0101010101010101010101010101010101010101010101010101010101010101'
      );
      expect(invocationTarget!.version).to.be.undefined;
      expect(invocationTarget!.protocolVersionMajor).to.equal(2);
    });

    it('ByPackageNameNoVersionTest', async () => {
      const testKey = PrivateKey.generate(KeyAlgorithm.SECP256K1);
      const runtimeArgs = Args.fromMap({});

      const transaction = new ContractCallBuilder()
        .from(testKey.publicKey)
        .payment(2_500_000_000, 2)
        .chainName('chain_name')
        .byPackageName('counter_package_name')
        .entryPoint('counter_inc')
        .runtimeArgs(runtimeArgs)
        .build();

      const txv1 = transaction.getTransactionV1();
      expect(txv1).to.exist;
      const target = txv1!.payload.fields.target.stored;
      expect(target).to.exist;
      const invocationTarget = target!.id.byPackageName;
      expect(invocationTarget).to.exist;
      expect(invocationTarget!.name).to.equal('counter_package_name');
      expect(invocationTarget!.version).to.be.undefined;
      expect(invocationTarget!.protocolVersionMajor).to.be.null;
    });

    it('ByPackageNameWithVersionTest', async () => {
      const testKey = PrivateKey.generate(KeyAlgorithm.SECP256K1);
      const runtimeArgs = Args.fromMap({});

      const transaction = new ContractCallBuilder()
        .from(testKey.publicKey)
        .payment(2_500_000_000, 2)
        .chainName('chain_name')
        .byPackageName('counter_package_name', 1, 2)
        .entryPoint('counter_inc')
        .runtimeArgs(runtimeArgs)
        .build();

      const txv1 = transaction.getTransactionV1();
      expect(txv1).to.exist;
      const target = txv1!.payload.fields.target.stored;
      expect(target).to.exist;
      const invocationTarget = target!.id.byPackageName;
      expect(invocationTarget).to.exist;
      expect(invocationTarget!.name).to.equal('counter_package_name');
      expect(invocationTarget!.version).to.equal(1);
      expect(invocationTarget!.protocolVersionMajor).to.equal(2);
    });

    it('ByPackageNameNoVersionJsonTest', async () => {
      const testKey = PrivateKey.generate(KeyAlgorithm.SECP256K1);
      const runtimeArgs = Args.fromMap({});

      const transaction = new ContractCallBuilder()
        .from(testKey.publicKey)
        .payment(2_500_000_000, 2)
        .chainName('chain_name')
        .byPackageName('counter_package_name')
        .entryPoint('counter_inc')
        .runtimeArgs(runtimeArgs)
        .build();

      const txv1 = transaction.getTransactionV1();
      expect(txv1).to.exist;
      const serializer = new TypedJSON(TransactionV1);
      const json = serializer.toPlainJson(txv1!);
      const jsonString = JSON.stringify(json);
      expect(jsonString).to.not.be.null;
      expect(jsonString).to.not.include('protocol_version_major');
    });

    it('ByPackageNameWithVersionJsonTest', async () => {
      const testKey = PrivateKey.generate(KeyAlgorithm.SECP256K1);
      const runtimeArgs = Args.fromMap({});

      const transaction = new ContractCallBuilder()
        .from(testKey.publicKey)
        .payment(2_500_000_000, 2)
        .chainName('chain_name')
        .byPackageName('counter_package_name', 1, 2)
        .entryPoint('counter_inc')
        .runtimeArgs(runtimeArgs)
        .build();

      const txv1 = transaction.getTransactionV1();
      expect(txv1).to.exist;
      const serializer = new TypedJSON(TransactionV1);
      const json = serializer.toPlainJson(txv1!);
      const jsonString = JSON.stringify(json);
      expect(jsonString).to.not.be.null;
      expect(jsonString).to.include('"protocol_version_major":2');
    });
  });
});

describe('NativeTransferBuilder id and recipient', () => {
  const AH2 = PrivateKey.generate(KeyAlgorithm.ED25519).publicKey.accountHash();
  const base = () =>
    new NativeTransferBuilder()
      .from(PK)
      .target(PK)
      .amount('2500000000')
      .chainName('casper-test')
      .payment(100_000_000);
  const v1Id = (b: NativeTransferBuilder) =>
    b
      .build()
      .getTransactionV1()!
      .payload.fields.args.getByName('id')
      ?.option?.inner?.ui64?.toString();
  const deployId = (b: NativeTransferBuilder) =>
    b.buildFor1_5().getDeploy()!.session.transfer!.args.getByName('id')?.option
      ?.inner;

  it('id 0 is kept on the V1 path', () => {
    expect(v1Id(base().id(0))).toBe('0');
  });

  it('id 0 is kept on the Deploy path', () => {
    expect(deployId(base().id(0))?.ui64?.toString()).toBe('0');
  });

  it('id as a string above 2^53 is exact', () => {
    expect(v1Id(base().id('9007199254740993'))).toBe('9007199254740993');
  });

  it('id as a BigNumber', () => {
    expect(v1Id(base().id(BigNumber.from(42)))).toBe('42');
  });

  it('no id adds no id arg on the V1 path', () => {
    const args = base().build().getTransactionV1()!.payload.fields.args;
    expect(args.getByName('id')).toBeUndefined();
  });

  it('no id is None on the Deploy path', () => {
    expect(deployId(base())).toBeFalsy();
  });

  it.each([null, ''])('id %j adds no id arg on the V1 path', v => {
    const args = base()
      .id(v as any)
      .build()
      .getTransactionV1()!.payload.fields.args;
    expect(args.getByName('id')).toBeUndefined();
  });

  it.each([null, ''])('id %j is None on the Deploy path', v => {
    expect(deployId(base().id(v as any))).toBeFalsy();
  });

  it.each(['abc', '1e3', ' 12 ', -1, 1.5, '18446744073709551616'])(
    'id %j throws a RangeError naming id',
    v => {
      expect(() => base().id(v)).toThrow(RangeError);
      expect(() => base().id(v)).toThrow(/\bid\b/);
    }
  );

  it('target then targetAccountHash sends to the account hash', () => {
    const args = base().targetAccountHash(AH2).build().getTransactionV1()!
      .payload.fields.args;
    expect(Array.from(args.getByName('target')!.byteArray!.bytes())).toEqual(
      Array.from(AH2.toBytes())
    );
  });

  it('target then targetAccountHash throws on the Deploy path', () => {
    expect(() => base().targetAccountHash(AH2).buildFor1_5()).toThrow(
      /targetAccountHash/
    );
  });

  it('targetAccountHash then target sends to the public key on both paths', () => {
    const b = base().targetAccountHash(AH2).target(PK);
    const v1 = b.build().getTransactionV1()!.payload.fields.args;
    expect(v1.getByName('target')?.publicKey?.toHex()).toBe(PK.toHex());
    const dep = b.buildFor1_5().getDeploy()!.session.transfer!.args;
    expect(dep.getByName('target')?.publicKey?.toHex()).toBe(PK.toHex());
  });
});

describe('TransactionBuilder.payment', () => {
  const make = () =>
    new NativeTransferBuilder().from(PK).target(PK).amount('1');

  it.each([1.5, -1, NaN, 2 ** 53])('rejects %s with a RangeError', v => {
    expect(() => make().payment(v)).toThrow(RangeError);
    expect(() => make().payment(v)).toThrow(/paymentAmount/);
  });

  const deployOf = (b: NativeTransferBuilder) =>
    b.chainName('casper-test').buildFor1_5().getDeploy()!;

  it('signs payment 0 as 0 on the Deploy path', () => {
    const deploy = deployOf(make().payment(0));
    expect(deploy.payment.getArgByName('amount')!.ui512!.toString()).toBe('0');
  });

  it('signs gas price tolerance 0 as gasPrice 0 on the Deploy path', () => {
    expect(deployOf(make().payment(5, 0)).header.gasPrice).toBe(0);
  });

  it('throws on the Deploy path when payment() was not called', () => {
    expect(() => deployOf(make())).toThrow('PaymentAmount is not specified');
  });

  it('builds with the largest safe integer on the V1 path', () => {
    const tx = make()
      .chainName('casper-test')
      .payment(Number.MAX_SAFE_INTEGER)
      .build();
    expect(
      tx.getTransactionV1()!.payload.pricingMode.paymentLimited?.paymentAmount
    ).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('accepts a safe integer', () => {
    const tx = make().chainName('casper-test').payment(100_000_000).build();
    expect(
      tx.getTransactionV1()!.payload.pricingMode.paymentLimited?.paymentAmount
    ).toBe(100000000);
  });
});

describe('auction builders buildFor1_5 contract hash', () => {
  const HASH = 'ab'.repeat(32);
  const builders: [string, () => any][] = [
    [
      'AddBid',
      () =>
        new NativeAddBidBuilder().validator(PK).amount('1').delegationRate(5)
    ],
    ['WithdrawBid', () => new NativeWithdrawBidBuilder().validator(PK)],
    ['Delegate', () => new NativeDelegateBuilder().validator(PK).amount('1')],
    ['Undelegate', () => new NativeUndelegateBuilder().validator(PK)],
    [
      'Redelegate',
      () => new NativeRedelegateBuilder().validator(PK).newValidator(PK)
    ],
    ['ActivateBid', () => new NativeActivateBidBuilder().validator(PK)]
  ];
  const configure = (b: any) => b.from(PK).payment(100_000_000);

  it.each(builders)('%s throws for an unknown chain', (_name, make) => {
    const b = configure(make()).chainName('casper-net-1');
    expect(() => b.buildFor1_5()).toThrow(/casper-net-1/);
  });

  it.each(builders)('%s calls an explicit contractHash', (_name, make) => {
    const b = configure(make()).chainName('casper-net-1').contractHash(HASH);
    const deploy = b.buildFor1_5().getDeploy()!;
    expect(deploy.session.storedContractByHash!.hash.hash.toHex()).toBe(HASH);
  });

  it('makeAuctionManagerDeploy throws for DevNet', () => {
    expect(() =>
      makeAuctionManagerDeploy({
        contractEntryPoint: AuctionManagerEntryPoint.delegate,
        delegatorPublicKeyHex: PK_HEX,
        validatorPublicKeyHex: PK_HEX,
        amount: '1',
        chainName: CasperNetworkName.DevNet
      } as any)
    ).toThrow(/dev-net/);
  });
});
