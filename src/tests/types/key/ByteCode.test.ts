import { expect } from 'vitest';

import {
  ByteCode,
  CLTypeKey,
  CLTypeList,
  CLValueParser,
  Hash,
  Key,
  KeyTypeID
} from '../../../types';

const hashHex = 'ab'.repeat(32);
const emptyHashHex = '00'.repeat(32);

describe('ByteCode', () => {
  it('V1 Wasm: fromJSON() / toPrefixedString() round-trips', () => {
    // fromJSON() expects the byte-code- outer prefix already stripped, same
    // as every caller in Key.createByType().
    const byteCode = ByteCode.fromJSON(`v1-wasm-${hashHex}`);

    expect(byteCode.isEmptyCode()).to.be.false;
    expect(byteCode.toPrefixedString()).to.equal(
      `byte-code-v1-wasm-${hashHex}`
    );
  });

  it('empty: fromJSON() / toPrefixedString() round-trips', () => {
    const byteCode = ByteCode.fromJSON(`empty-${emptyHashHex}`);

    expect(byteCode.isEmptyCode()).to.be.true;
    expect(byteCode.toPrefixedString()).to.equal(
      `byte-code-empty-${emptyHashHex}`
    );
  });

  it('fromJSON() rejects an unrecognized prefix', () => {
    expect(() => ByteCode.fromJSON(`bogus-${hashHex}`)).to.throw(
      'Invalid ByteCode format'
    );
  });

  it('V1 Wasm: toBytes() / fromBytes() round-trips', () => {
    const byteCode = ByteCode.fromJSON(`v1-wasm-${hashHex}`);
    const { result } = ByteCode.fromBytes(byteCode.toBytes());

    expect(result.isEmptyCode()).to.be.false;
    expect(result.toPrefixedString()).to.equal(byteCode.toPrefixedString());
  });

  it('empty: toBytes() / fromBytes() round-trips', () => {
    const byteCode = ByteCode.fromJSON(`empty-${emptyHashHex}`);
    const bytes = byteCode.toBytes();

    expect(bytes).to.deep.equal(Uint8Array.from([0]));
    expect(ByteCode.fromBytes(bytes).result.isEmptyCode()).to.be.true;
  });

  it('round-trips through Key.newKey() / toPrefixedString() / bytes()', () => {
    const prefixedStr = `byte-code-v1-wasm-${hashHex}`;
    const key = Key.newKey(prefixedStr);

    expect(key.type).to.equal(KeyTypeID.ByteCode);
    expect(key.toPrefixedString()).to.equal(prefixedStr);

    const { result: parsedKey } = Key.fromBytes(key.bytes());
    expect(parsedKey.toPrefixedString()).to.equal(prefixedStr);
  });

  it('newByteCodeKindFromByte() rejects an unrecognized tag', () => {
    expect(() => ByteCode.newByteCodeKindFromByte(9)).to.throw(
      'Invalid ByteCodeKind'
    );
  });
});

describe('ByteCode.fromBytes() remainder', () => {
  const hk = `01${'cc'.repeat(32)}`;
  const fromHex = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
  const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

  it('Empty: Key.fromBytes() leaves nothing for a lone key', () => {
    const { result, bytes } = Key.fromBytes(fromHex('1200'));

    expect(result.byteCode?.isEmptyCode()).to.be.true;
    expect(bytes).to.have.lengthOf(0);
  });

  const parseList = (input: string) =>
    CLValueParser.fromBytesByType(fromHex(input), new CLTypeList(CLTypeKey))
      .result;

  it('Empty: reads 2 keys from a List<Key> and re-encodes it', () => {
    const input = `02000000${'1200'}${hk}`;
    const list = parseList(input);
    const [first, second] = list.list!.elements.map(e => e.key!);

    expect(list.list!.elements).to.have.lengthOf(2);
    expect(first.type).to.equal(KeyTypeID.ByteCode);
    expect(first.byteCode?.isEmptyCode()).to.be.true;
    expect(second.type).to.equal(KeyTypeID.Hash);
    expect(hex(list.bytes())).to.equal(input);
  });

  it('V1: reads 2 keys from a List<Key> and re-encodes it', () => {
    const input = `02000000${'1201'}${'65'.repeat(32)}${hk}`;
    const list = parseList(input);
    const [first, second] = list.list!.elements.map(e => e.key!);

    expect(list.list!.elements).to.have.lengthOf(2);
    expect(first.type).to.equal(KeyTypeID.ByteCode);
    expect(first.byteCode?.isEmptyCode()).to.be.false;
    expect(second.type).to.equal(KeyTypeID.Hash);
    expect(hex(list.bytes())).to.equal(input);
  });

  it('V1: throws on a short hash', () => {
    expect(() => Key.fromBytes(fromHex(`1201${'65'.repeat(31)}`))).to.throw(
      Error
    );
  });

  it('V2: Key.fromBytes() leaves the remainder and re-encodes the key', () => {
    const w = '65'.repeat(32);
    const { result, bytes } = Key.fromBytes(fromHex(`1202${w}ab`));

    expect(result.byteCode?.isEmptyCode()).to.be.false;
    expect(hex(bytes)).to.equal('ab');
    expect(hex(result.bytes())).to.equal(`1202${w}`);
  });

  it('rejects an unknown ByteCode tag', () => {
    expect(() => Key.fromBytes(fromHex(`1203${'65'.repeat(32)}`))).to.throw(
      'Invalid ByteCodeKind'
    );
  });
});

describe('ByteCode V2 strings', () => {
  const w = '65'.repeat(32);

  it('parses and prints byte-code-v2-wasm-', () => {
    const source = `byte-code-v2-wasm-${w}`;
    const key = Key.newKey(source);

    expect(key.type).to.equal(KeyTypeID.ByteCode);
    expect(key.toPrefixedString()).to.equal(source);
  });

  it('rejects non-hex in the hash', () => {
    expect(() => Key.newKey(`byte-code-v2-wasm-${w.slice(2)}zz`)).to.throw(
      Error
    );
  });
});

describe('ByteCode variant consistency', () => {
  const hash = Hash.fromHex(hashHex);

  it('isEmptyCode() is false when a Wasm hash is set', () => {
    expect(new ByteCode(undefined, true, hash).isEmptyCode()).to.be.false;
    expect(new ByteCode(hash, true).isEmptyCode()).to.be.false;
    expect(new ByteCode(undefined, true).isEmptyCode()).to.be.true;
  });

  it('throws when both V1 and V2 hashes are given', () => {
    expect(() => new ByteCode(hash, false, hash)).to.throw('ByteCode:');
  });
});
