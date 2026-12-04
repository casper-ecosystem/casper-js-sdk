import { expect } from 'vitest';

import {
  URef,
  UrefAccess,
  Conversions,
  CLValue,
  CLValueParser
} from '../../../types';

const urefAddr =
  '2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a';
const RWExampleURef = new URef(
  Conversions.decodeBase16(urefAddr),
  UrefAccess.ReadAddWrite
);

const formattedStr =
  'uref-ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff-007';

describe('CLUref', () => {
  it('Should be valid by construction', () => {
    const badFn1 = () =>
      new URef(Conversions.decodeBase16('3a3a3a'), UrefAccess.ReadAddWrite);
    // Deliberately out of range to exercise the runtime guard; the cast is
    // what keeps the negative case compilable.
    const badFn2 = () =>
      new URef(Conversions.decodeBase16(urefAddr), 10 as UrefAccess);

    expect(RWExampleURef).to.be.an.instanceof(URef);
    expect(badFn1).to.throw('Invalid URef data length; expected 32');
    expect(badFn2).to.throw('Unsupported AccessRights');
  });

  it('fromFormattedString() / toFormattedString() proper value', () => {
    const myURef = URef.fromString(formattedStr);
    const badFn1 = () => URef.fromString('xxxx-ttttttttttttttt-000');
    const badFn2 = () => URef.fromString('uref-ttttttttttttttt');

    expect(myURef).to.be.an.instanceof(URef);
    expect(myURef.toPrefixedString()).to.be.eq(formattedStr);
    expect(badFn1).to.throw("Prefix is not 'uref-");
    expect(badFn2).to.throw('incorrect uref format');
  });

  it('toBytes() / fromBytes() proper values', () => {
    const expectedBytes = Uint8Array.from([...Array(32).fill(42), 7]);
    const urefValue = CLValue.newCLUref(RWExampleURef);
    const toBytes = urefValue.bytes();
    const fromBytes = CLValueParser.fromBytesByType(
      expectedBytes,
      urefValue.type
    );

    expect(toBytes).to.be.deep.eq(expectedBytes);
    expect(fromBytes?.result?.uref).to.be.deep.eq(RWExampleURef);
  });

  it('fromJSON() / toJSON()', () => {
    const urefValue = CLValue.newCLUref(RWExampleURef);
    const json = CLValueParser.toJSON(urefValue);
    const expectedJson = JSON.parse(
      '{"bytes":"2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a07","cl_type":"URef"}'
    );

    expect(CLValueParser.fromJSON(expectedJson).uref).to.be.deep.eq(
      RWExampleURef
    );
    expect(json).to.be.deep.eq(expectedJson);
  });
});

describe('URef stream parsing and strict strings', () => {
  const A = 'aa'.repeat(32);
  const hex = (s: string) => Conversions.decodeBase16(s);

  it('returns the tail after the 33 URef bytes', () => {
    const { result, bytes } = URef.fromBytes(hex(A + '07' + 'ff'));
    expect(Conversions.encodeBase16(result.data)).to.eq(A);
    expect(result.access).to.eq(7);
    expect(Conversions.encodeBase16(bytes)).to.eq('ff');
  });

  it('returns an empty remainder for exact input', () => {
    expect(URef.fromBytes(hex(A + '07')).bytes.length).to.eq(0);
  });

  it('rejects 32 bytes', () => {
    expect(() => URef.fromBytes(hex(A))).to.throw('Invalid URef bytes length');
  });

  it('does not alias the input buffer', () => {
    const buf = hex(A + '07');
    const { result } = URef.fromBytes(buf);
    buf[0] = 0;
    expect(result.data[0]).to.eq(0xaa);
  });

  it('parses the canonical string and short access', () => {
    const canonical = 'uref-' + A + '-007';
    expect(URef.fromString(canonical).toPrefixedString()).to.eq(canonical);
    expect(URef.fromString('uref-' + A + '-7').toPrefixedString()).to.eq(
      canonical
    );
  });

  it('rejects malformed hex', () => {
    expect(() => URef.fromString('uref-' + A + 'zz-007')).to.throw(
      'incorrect uref format'
    );
    expect(() => URef.fromString('uref-' + A + 'a-007')).to.throw(
      'incorrect uref format'
    );
  });

  it('rejects malformed access', () => {
    for (const tail of ['-007junk', '-007-extra', '- 07', '--0']) {
      expect(() => URef.fromString('uref-' + A + tail)).to.throw(
        'incorrect uref format'
      );
    }
  });

  it('rejects out-of-range access', () => {
    expect(() => URef.fromString('uref-' + A + '-010')).to.throw(
      'Unsupported AccessRights'
    );
  });
});

describe('URef access validation', () => {
  const data = () => new Uint8Array(32);

  it('accepts every valid access value', () => {
    const u = new URef(data(), UrefAccess.ReadAddWrite);

    expect(u.access).to.equal(UrefAccess.ReadAddWrite);
  });

  it('rejects an enum name string', () => {
    expect(
      () => new URef(data(), 'ReadAddWrite' as unknown as UrefAccess)
    ).to.throw('Unsupported AccessRights');
  });

  it('rejects out-of-range and non-integer access', () => {
    for (const bad of [8, -1, 1.5]) {
      expect(() => new URef(data(), bad as UrefAccess)).to.throw(
        'Unsupported AccessRights'
      );
    }
  });

  it('setAccess rejects invalid values and leaves access unchanged', () => {
    const u = new URef(data(), UrefAccess.ReadAddWrite);

    for (const bad of [8, 263]) {
      expect(() => u.setAccess(bad as UrefAccess)).to.throw(
        'Unsupported AccessRights'
      );
      expect(u.access).to.equal(UrefAccess.ReadAddWrite);
    }
  });

  it('setAccess applies a valid value', () => {
    const u = new URef(data(), UrefAccess.ReadAddWrite);
    u.setAccess(UrefAccess.Read);

    expect(u.bytes()[32]).to.equal(1);
  });
});
