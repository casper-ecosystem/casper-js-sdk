import { expect } from 'vitest';

import {
  Args,
  ByPackageHashInvocationTarget,
  ByPackageNameInvocationTarget,
  ContractHash,
  ExecutableDeployItem,
  Hash,
  StoredVersionedContractByHash,
  StoredVersionedContractByName,
  TransactionInvocationTarget,
  TransactionTarget
} from '../../types';
// Not re-exported from the barrel.
import { CalltableSerialization } from '../../types/CalltableSerialization';

describe('TransactionTarget', () => {
  it('ignores null version for stored versioned contract by hash', () => {
    const session = new ExecutableDeployItem();
    session.storedVersionedContractByHash = new StoredVersionedContractByHash(
      ContractHash.fromJSON(
        'hash-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
      ),
      'mint',
      Args.fromMap({})
    );
    (session.storedVersionedContractByHash as any).version = null;

    const target = TransactionTarget.newTransactionTargetFromSession(session);

    expect(target.stored?.id.byPackageHash?.version).to.equal(undefined);
  });

  it('keeps numeric version for stored versioned contract by hash', () => {
    const session = new ExecutableDeployItem();
    session.storedVersionedContractByHash = new StoredVersionedContractByHash(
      ContractHash.fromJSON(
        'hash-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
      ),
      'mint',
      Args.fromMap({}),
      7
    );

    const target = TransactionTarget.newTransactionTargetFromSession(session);

    expect(target.stored?.id.byPackageHash?.version).to.equal(7);
  });

  it('ignores null version for stored versioned contract by name', () => {
    const session = new ExecutableDeployItem();
    session.storedVersionedContractByName = new StoredVersionedContractByName(
      'cep78',
      'mint',
      Args.fromMap({})
    );
    (session.storedVersionedContractByName as any).version = null;

    const target = TransactionTarget.newTransactionTargetFromSession(session);

    expect(target.stored?.id.byPackageName?.version).to.equal(undefined);
  });
});

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const pkgHash = (version?: number | null, pvm: number | null = null) => {
  const p = new ByPackageHashInvocationTarget();
  p.addr = Hash.fromHex('ab'.repeat(32));
  p.version = version as number | undefined;
  p.protocolVersionMajor = pvm;
  const t = new TransactionInvocationTarget();
  t.byPackageHash = p;
  return t;
};
const pkgName = (version?: number) => {
  const p = new ByPackageNameInvocationTarget();
  p.name = 'pkg';
  p.version = version;
  p.protocolVersionMajor = null;
  const t = new TransactionInvocationTarget();
  t.byPackageName = p;
  return t;
};

describe('TransactionInvocationTarget variants', () => {
  it('toBytes throws when two variants are set', () => {
    const t = pkgHash(1);
    t.byHash = Hash.fromHex('cd'.repeat(32));
    expect(() => t.toBytes()).toThrow(/exactly one variant/);
  });

  it.each([
    [0, '0100000000'],
    [undefined, '00'],
    [null, '00']
  ])('encodes package version %s as %s', (version, expected) => {
    const table = CalltableSerialization.fromBytes(pkgHash(version).toBytes());
    expect(hex(table.getField(2)!)).toBe(expected);
  });

  it('encodes protocolVersionMajor 0 as a present field', () => {
    const table = CalltableSerialization.fromBytes(pkgHash(1, 0).toBytes());
    expect(hex(table.getField(3)!)).toBe('00000000');
  });

  it('omits protocolVersionMajor when null', () => {
    const table = CalltableSerialization.fromBytes(pkgHash(1, null).toBytes());
    expect(table.getField(3)).toBeUndefined();
  });

  it.each([[undefined], [0], [7]])('round-trips package version %s', v => {
    expect(
      TransactionInvocationTarget.fromBytes(pkgHash(v).toBytes()).byPackageHash
        ?.version
    ).toBe(v);
    expect(
      TransactionInvocationTarget.fromBytes(pkgName(v).toBytes()).byPackageName
        ?.version
    ).toBe(v);
  });
});
