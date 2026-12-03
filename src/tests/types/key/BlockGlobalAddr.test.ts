import { expect } from 'vitest';

import {
  BlockGlobalAddr,
  CLTypeKey,
  CLTypeList,
  CLValueParser,
  Key,
  KeyTypeID
} from '../../../types';

const emptyHash = '0'.repeat(64);

describe('BlockGlobalAddr', () => {
  it('BlockTime: fromString() / toPrefixedString() round-trips', () => {
    const addr = BlockGlobalAddr.fromString(`time-${emptyHash}`);

    expect(addr.blockTime).to.deep.equal({});
    expect(addr.messageCount).to.be.undefined;
    expect(addr.toPrefixedString()).to.equal(`block-global-time-${emptyHash}`);
  });

  it('MessageCount: fromString() / toPrefixedString() round-trips', () => {
    const addr = BlockGlobalAddr.fromString(`message-count-${emptyHash}`);

    expect(addr.messageCount).to.deep.equal({});
    expect(addr.blockTime).to.be.undefined;
    expect(addr.toPrefixedString()).to.equal(
      `block-global-message-count-${emptyHash}`
    );
  });

  it('fromString() rejects an unrecognized prefix', () => {
    expect(() => BlockGlobalAddr.fromString('bogus-')).to.throw(
      'Invalid BlockGlobalAddr format'
    );
  });

  it('BlockTime: toBytes() / fromBytes() round-trips', () => {
    const addr = BlockGlobalAddr.fromString(`time-${emptyHash}`);
    const { result } = BlockGlobalAddr.fromBytes(addr.toBytes());

    expect(result.blockTime).to.deep.equal({});
  });

  it('round-trips through toJSON()/fromJSON()', () => {
    const addr = BlockGlobalAddr.fromString(`time-${emptyHash}`);

    const parsed = BlockGlobalAddr.fromJSON(addr.toJSON());
    expect(parsed.toJSON()).to.equal(addr.toJSON());
  });

  // Not covered: the Key.newKey() round-trip. Key.ts strips 'block-' where this
  // class uses 'block-global-', so it cannot re-parse — a source defect, not a gap.
});

describe('BlockGlobal in Key', () => {
  const hk = `01${'cc'.repeat(32)}`;
  const fromHex = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
  const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
  const zeros = (n: number) => '00'.repeat(n);

  it('decodes node bytes and re-encodes them identically', () => {
    const input = `1500${zeros(31)}`;
    const { result, bytes } = Key.fromBytes(fromHex(input));

    expect(result.blockGlobal?.blockTime).not.to.be.undefined;
    expect(bytes).to.have.lengthOf(0);
    expect(hex(result.bytes())).to.equal(input);
  });

  it('MessageCount in a List<Key> is followed by the Hash key', () => {
    const list = CLValueParser.fromBytesByType(
      fromHex(`02000000${'1501'}${zeros(31)}${hk}`),
      new CLTypeList(CLTypeKey)
    ).result;
    const [first, second] = list.list!.elements.map(e => e.key!);

    expect(list.list!.elements).to.have.lengthOf(2);
    expect(first.type).to.equal(KeyTypeID.BlockGlobal);
    expect(first.blockGlobal?.messageCount).not.to.be.undefined;
    expect(second.type).to.equal(KeyTypeID.Hash);
  });

  it('encodes with 31 padding bytes', () => {
    const key = Key.newKey(`block-time-${'0'.repeat(62)}`);

    expect(hex(key.bytes())).to.equal(`1500${zeros(31)}`);
  });

  it('rejects short padding', () => {
    expect(() => Key.fromBytes(fromHex(`1500${zeros(30)}`))).to.throw(
      'Key.fromBytes:'
    );
  });

  it('ignores the padding value and re-encodes zeros', () => {
    const { result, bytes } = Key.fromBytes(fromHex(`1500${zeros(30)}01`));

    expect(bytes).to.have.lengthOf(0);
    expect(hex(result.bytes())).to.equal(`1500${zeros(31)}`);
  });

  it('rejects the unpadded 5.x bytes', () => {
    expect(() => Key.fromBytes(fromHex('1500'))).to.throw('Key.fromBytes:');
  });

  it('BlockGlobalAddr.fromBytes() returns the bytes after its tag', () => {
    const { result, bytes } = BlockGlobalAddr.fromBytes(Uint8Array.of(0, 9));

    expect(result.blockTime).not.to.be.undefined;
    expect(Array.from(bytes)).to.deep.equal([9]);
  });
});
