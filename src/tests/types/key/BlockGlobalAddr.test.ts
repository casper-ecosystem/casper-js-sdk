import { expect } from 'vitest';

import {
  BlockGlobalAddr,
  BlockGlobalAddrTag,
  CLTypeKey,
  CLTypeList,
  CLValueParser,
  Key,
  KeyTypeID
} from '../../../types';

const emptyHash = '0'.repeat(64);
const p62 = '0'.repeat(62);

describe('BlockGlobalAddr', () => {
  it('BlockTime: fromString() / toPrefixedString() round-trips', () => {
    const addr = BlockGlobalAddr.fromString(`time-${emptyHash}`);

    expect(addr.blockTime).to.deep.equal({});
    expect(addr.messageCount).to.be.undefined;
    expect(addr.toPrefixedString()).to.equal(`block-time-${'0'.repeat(62)}`);
  });

  it('MessageCount: fromString() / toPrefixedString() round-trips', () => {
    const addr = BlockGlobalAddr.fromString(`message-count-${emptyHash}`);

    expect(addr.messageCount).to.deep.equal({});
    expect(addr.blockTime).to.be.undefined;
    expect(addr.toPrefixedString()).to.equal(
      `block-message-count-${'0'.repeat(62)}`
    );
  });

  it('fromString() rejects an unrecognized prefix', () => {
    expect(() => BlockGlobalAddr.fromString('bogus-')).to.throw(
      'Invalid BlockGlobalAddr format'
    );
  });

  it('parses the node form and prints it back', () => {
    const time = Key.newKey(`block-time-${p62}`);
    const count = Key.newKey(`block-message-count-${p62}`);

    expect(time.blockGlobal?.blockTime).not.to.be.undefined;
    expect(time.toPrefixedString()).to.equal(`block-time-${p62}`);
    expect(count.blockGlobal?.messageCount).not.to.be.undefined;
    expect(count.toPrefixedString()).to.equal(`block-message-count-${p62}`);
  });

  it('parses the legacy form and prints the node form', () => {
    const addr = BlockGlobalAddr.fromString(`block-global-time-${emptyHash}`);

    expect(addr.blockTime).to.deep.equal({});
    expect(addr.toPrefixedString()).to.equal(`block-time-${p62}`);
  });

  it('parses the body form with either padding length', () => {
    expect(
      BlockGlobalAddr.fromString(`message-count-${p62}`).messageCount
    ).to.deep.equal({});
    expect(
      BlockGlobalAddr.fromString(`time-${emptyHash}`).blockTime
    ).to.deep.equal({});
  });

  it('ignores the padding value and prints zeros', () => {
    const key = Key.newKey(`block-time-1${p62.slice(1)}`);

    expect(key.blockGlobal?.blockTime).not.to.be.undefined;
    expect(key.toPrefixedString()).to.equal(`block-time-${p62}`);
  });

  it.each([
    ['too long', `block-time-${p62}0000`],
    ['non-hex', `block-time-zz${p62.slice(2)}`],
    ['empty', 'block-time-']
  ])('rejects %s padding', (_, source) => {
    expect(() => Key.newKey(source)).to.throw('Invalid BlockGlobalAddr format');
  });

  it('rejects the legacy and node heads together', () => {
    expect(() =>
      BlockGlobalAddr.fromString(`block-global-block-time-${p62}`)
    ).to.throw('Invalid BlockGlobalAddr format');
  });

  it.each([`block-time-${p62}`, `block-message-count-${p62}`])(
    'round-trips %s through Key.newKey()',
    source => {
      const key = Key.newKey(source);

      expect(Key.newKey(key.toPrefixedString()).toPrefixedString()).to.equal(
        source
      );
    }
  );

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

  it('accepts nonzero padding and re-encodes the bytes it read', () => {
    const { result, bytes } = Key.fromBytes(fromHex(`1500${zeros(30)}01`));

    expect(result.blockGlobal?.blockTime).to.deep.equal({});
    expect(bytes).to.have.lengthOf(0);
    expect(hex(result.bytes())).to.equal(`1500${zeros(30)}01`);
  });

  it('keeps nonzero padding through a CLValue JSON round trip', () => {
    const input = { cl_type: 'Key', bytes: `1500${zeros(30)}01` };

    const parsed = CLValueParser.fromJSON(input);

    expect(CLValueParser.toJSON(parsed).bytes).to.equal(input.bytes);
  });

  it('rejects the unpadded 5.x bytes', () => {
    expect(() => Key.fromBytes(fromHex('1500'))).to.throw('Key.fromBytes:');
  });

  it('BlockGlobalAddr.fromBytes() returns the bytes after its tag', () => {
    const { result, bytes } = BlockGlobalAddr.fromBytes(Uint8Array.of(0, 9));

    expect(result.blockTime).not.to.be.undefined;
    expect(Array.from(bytes)).to.deep.equal([9]);
  });

  it('decodes ProtocolVersion bytes and re-encodes them identically', () => {
    const input = `1502${zeros(31)}`;
    const { result, bytes } = Key.fromBytes(fromHex(input));

    expect(result.blockGlobal?.protocolVersion).not.to.be.undefined;
    expect(result.blockGlobal?.blockTime).to.be.undefined;
    expect(result.blockGlobal?.messageCount).to.be.undefined;
    expect(result.blockGlobal?.addressableEntity).to.be.undefined;
    expect(bytes).to.have.lengthOf(0);
    expect(hex(result.bytes())).to.equal(input);
  });

  it('decodes AddressableEntity bytes and re-encodes them identically', () => {
    const input = `1503${zeros(31)}`;
    const { result, bytes } = Key.fromBytes(fromHex(input));

    expect(result.blockGlobal?.addressableEntity).not.to.be.undefined;
    expect(result.blockGlobal?.protocolVersion).to.be.undefined;
    expect(bytes).to.have.lengthOf(0);
    expect(hex(result.bytes())).to.equal(input);
  });

  it('rejects an unknown BlockGlobal tag', () => {
    expect(() => Key.fromBytes(fromHex(`1504${zeros(31)}`))).to.throw(
      'Invalid BlockGlobalAddrTag'
    );
  });
});

describe('BlockGlobal ProtocolVersion and AddressableEntity strings', () => {
  it('exposes the tag constants', () => {
    expect(BlockGlobalAddrTag.ProtocolVersion).to.equal(2);
    expect(BlockGlobalAddrTag.AddressableEntity).to.equal(3);
  });

  it('ProtocolVersion: parses and prints the node form', () => {
    const source = `block-protocol-version-${p62}`;
    const key = Key.newKey(source);

    expect(key.blockGlobal?.protocolVersion).not.to.be.undefined;
    expect(key.toPrefixedString()).to.equal(source);
  });

  it('AddressableEntity: parses and prints the node form', () => {
    const source = `block-addressable-entity-${p62}`;
    const key = Key.newKey(source);

    expect(key.blockGlobal?.addressableEntity).not.to.be.undefined;
    expect(key.toPrefixedString()).to.equal(source);
  });

  it('accepts the legacy head and 64-character padding', () => {
    expect(
      BlockGlobalAddr.fromString(`block-global-protocol-version-${p62}00`)
        .protocolVersion
    ).not.to.be.undefined;
  });
});

describe('BlockGlobalAddr through Key.newKey()', () => {
  it.each([
    [`block-global-time-${emptyHash}`, `block-time-${p62}`],
    [`block-global-message-count-${emptyHash}`, `block-message-count-${p62}`]
  ])('reads the legacy form %s', (source, printed) => {
    expect(Key.newKey(source).toPrefixedString()).to.equal(printed);
  });

  it.each([`block-block-time-${p62}`, `block-global-block-time-${p62}`])(
    'rejects the doubled head %s',
    source => {
      expect(() => Key.newKey(source)).to.throw(
        'Invalid BlockGlobalAddr format'
      );
    }
  );
});

describe('BlockGlobalAddr variant count', () => {
  it.each([
    ['no variant', new BlockGlobalAddr()],
    ['two variants', new BlockGlobalAddr({}, undefined, {})],
    ['all variants', new BlockGlobalAddr({}, {}, {}, {})]
  ])('throws from toBytes() and toPrefixedString() with %s', (_, addr) => {
    expect(() => addr.toBytes()).to.throw('BlockGlobalAddr:');
    expect(() => addr.toPrefixedString()).to.throw('BlockGlobalAddr:');
  });
});
