import { expect } from 'vitest';

import {
  EntityAddr,
  EntryPointAddr,
  EntryPointError,
  Key
} from '../../../types';

const hashHex = 'ab'.repeat(32);
const entityAddr = EntityAddr.fromPrefixedString(`entity-account-${hashHex}`);

describe('EntryPointAddr', () => {
  it('V1: fromString() / toPrefixedString() round-trips', () => {
    const nameHex = 'deadbeef'.repeat(8);
    const str = `v1-${entityAddr.toPrefixedString()}-${nameHex}`;

    const addr = EntryPointAddr.fromString(str);

    expect(addr.vmCasperV1?.nameBytes).to.deep.equal(
      Uint8Array.from(Array(8).fill([0xde, 0xad, 0xbe, 0xef]).flat())
    );
    expect(addr.toPrefixedString()).to.equal(str);
  });

  it('V2: fromString() / toPrefixedString() round-trips', () => {
    // selector is written little-endian, so 42 (0x2a) round-trips as 2a000000.
    const str = `v2-${entityAddr.toPrefixedString()}-2a000000`;

    const addr = EntryPointAddr.fromString(str);

    expect(addr.vmCasperV2?.selector).to.equal(42);
    expect(addr.toPrefixedString()).to.equal(str);
  });

  it('fromString() rejects a string with an unrecognized version prefix', () => {
    expect(() =>
      EntryPointAddr.fromString(`v3-${entityAddr.toPrefixedString()}-00`)
    ).to.throw(EntryPointError, 'Invalid EntryPoint format');
  });

  // `toBytes` lays V1 out as tag(1) + entityBytes(33) + nameBytes(32), and the
  // entity's 33 bytes are its own kind tag plus the hash.
  it('V1: round-trips the name bytes through toBytes()/fromBytes()', () => {
    const addr = EntryPointAddr.fromString(
      `v1-${entityAddr.toPrefixedString()}-${'cd'.repeat(32)}`
    );
    const { result, bytes } = EntryPointAddr.fromBytes(addr.toBytes());

    expect(result.vmCasperV1?.nameBytes).to.deep.equal(
      addr.vmCasperV1?.nameBytes
    );
    expect(result.vmCasperV1?.entityAddr.toPrefixedString()).to.equal(
      entityAddr.toPrefixedString()
    );
    // Nothing left over: a reader that returns already-consumed bytes here
    // corrupts whatever `Key.fromBytes` decodes next.
    expect(bytes).to.have.lengthOf(0);
  });

  it('V2: round-trips the selector through toBytes()/fromBytes()', () => {
    const addr = EntryPointAddr.fromString(
      `v2-${entityAddr.toPrefixedString()}-2a000000`
    );
    const { result } = EntryPointAddr.fromBytes(addr.toBytes());

    expect(result.vmCasperV2?.selector).to.equal(addr.vmCasperV2?.selector);
  });
});

describe('EntryPointAddr.fromBytes() lengths', () => {
  const contract = `02${'dd'.repeat(32)}`;
  const fromHex = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));

  it('V1 reads 32 name bytes and returns the rest', () => {
    const { result, bytes } = EntryPointAddr.fromBytes(
      fromHex(`00${contract}${'ee'.repeat(32)}ff`)
    );

    expect(result.vmCasperV1?.nameBytes).to.have.lengthOf(32);
    expect(Array.from(bytes)).to.deep.equal([0xff]);
  });

  it('V1 rejects a short name', () => {
    expect(() =>
      EntryPointAddr.fromBytes(fromHex(`00${contract}${'ee'.repeat(31)}`))
    ).to.throw('EntryPointAddr.fromBytes:');
  });

  it('V2 reads a little-endian selector', () => {
    const { result, bytes } = EntryPointAddr.fromBytes(
      fromHex(`01${contract}01020304`)
    );

    expect(result.vmCasperV2?.selector).to.equal(0x04030201);
    expect(bytes).to.have.lengthOf(0);
  });

  it('V2 rejects a short selector with a plain Error', () => {
    const run = () => EntryPointAddr.fromBytes(fromHex(`01${contract}010203`));

    expect(run).to.throw('EntryPointAddr.fromBytes:');
    expect(run).not.to.throw(RangeError);
  });
});

describe('EntryPointAddr.fromString() strict strings', () => {
  const ES = 'entity-contract-' + 'dd'.repeat(32);

  it('V1 canonical', () => {
    const str = 'entry-point-v1-' + ES + '-' + 'ee'.repeat(32);
    expect(Key.newKey(str).toPrefixedString()).to.equal(str);
  });

  it.each(['ee'.repeat(31), 'ee'.repeat(32) + 'zz'])(
    'V1 rejects name %s',
    n => {
      expect(() => Key.newKey('entry-point-v1-' + ES + '-' + n)).to.throw(
        'EntryPointAddr.fromString:'
      );
    }
  );

  it('V2 canonical', () => {
    const addr = EntryPointAddr.fromString('v2-' + ES + '-01020304');
    expect(addr.vmCasperV2?.selector).to.equal(0x04030201);
    const str = 'entry-point-v2-' + ES + '-01020304';
    expect(Key.newKey(str).toPrefixedString()).to.equal(str);
  });

  it.each(['010203', '0102030405', '0102030z'])('V2 rejects selector %s', s => {
    expect(() => EntryPointAddr.fromString('v2-' + ES + '-' + s)).to.throw(
      'EntryPointAddr.fromString:'
    );
  });
});
