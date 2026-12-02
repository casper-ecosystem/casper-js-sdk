import { expect } from 'vitest';

import {
  CLValue,
  CLValueResult,
  CLValueParser,
  CLTypeResult,
  CLTypeString,
  CLTypeUInt32,
  CLTypeList,
  CLTypeUInt8
} from '../../../types';
import { expectByteRoundTrip } from '../../roundtrip';

describe('CLValueResult', () => {
  it('Ok(U32) reports success and holds its inner value', () => {
    const inner = CLValue.newCLUInt32(42);
    const result = CLValue.newCLResult(CLTypeUInt32, CLTypeString, inner, true);

    expect(result.result).to.be.an.instanceof(CLValueResult);
    expect(result.result?.isSuccess).to.be.true;
    expect(result.result?.value()).to.deep.equal(inner);
    expect(result.type).to.be.an.instanceof(CLTypeResult);
    expect(result.toString()).to.equal('Ok(42)');
  });

  it('Err(String) reports failure and holds its inner value', () => {
    const inner = CLValue.newCLString('boom');
    const result = CLValue.newCLResult(
      CLTypeUInt32,
      CLTypeString,
      inner,
      false
    );

    expect(result.result?.isSuccess).to.be.false;
    expect(result.result?.value()).to.deep.equal(inner);
    expect(result.toString()).to.equal('Err(boom)');
  });

  it('throws when the inner value type does not match the declared Ok/Err type', () => {
    expect(() =>
      CLValue.newCLResult(
        CLTypeUInt32,
        CLTypeString,
        CLValue.newCLString('wrong type for Ok'),
        true
      )
    ).to.throw(/does not match the expected type/);
  });

  it('Ok(U32) round-trips through bytes', () => {
    expectByteRoundTrip(
      CLValue.newCLResult(
        CLTypeUInt32,
        CLTypeString,
        CLValue.newCLUInt32(7),
        true
      )
    );
  });

  it('Err(String) round-trips through bytes', () => {
    expectByteRoundTrip(
      CLValue.newCLResult(
        CLTypeUInt32,
        CLTypeString,
        CLValue.newCLString('nope'),
        false
      )
    );
  });

  it('Ok(U32) toJSON() / fromJSON()', () => {
    const result = CLValue.newCLResult(
      CLTypeUInt32,
      CLTypeString,
      CLValue.newCLUInt32(42),
      true
    );
    const json = CLValueParser.toJSON(result);
    const expectedJson = JSON.parse(
      '{"bytes":"012a000000","cl_type":{"Result":{"ok":"U32","err":"String"}}}'
    );

    expect(json).to.deep.equal(expectedJson);
    expect(CLValueParser.fromJSON(expectedJson)).to.deep.equal(result);
  });

  it('Err(String) toJSON() / fromJSON()', () => {
    const result = CLValue.newCLResult(
      CLTypeUInt32,
      CLTypeString,
      CLValue.newCLString('bad'),
      false
    );
    const json = CLValueParser.toJSON(result);
    const expectedJson = JSON.parse(
      '{"bytes":"0003000000626164","cl_type":{"Result":{"ok":"U32","err":"String"}}}'
    );

    expect(json).to.deep.equal(expectedJson);
    expect(CLValueParser.fromJSON(expectedJson)).to.deep.equal(result);
  });
});

describe('CLValueResult tags', () => {
  const clType = { Result: { ok: 'U8', err: 'U8' } };

  it('rejects a tag other than 0 or 1', () => {
    expect(() =>
      CLValueParser.fromJSON({ cl_type: clType, bytes: '0205' })
    ).to.throw('CLValueResult.fromBytes: invalid tag 2');
  });

  it('decodes Ok and Err and round-trips their bytes', () => {
    const ok = CLValueParser.fromJSON({ cl_type: clType, bytes: '0105' });
    const err = CLValueParser.fromJSON({ cl_type: clType, bytes: '0005' });

    expect(ok.result?.isSuccess).to.be.true;
    expect(err.result?.isSuccess).to.be.false;
    expect(CLValueParser.toJSON(ok).bytes).to.eq('0105');
    expect(CLValueParser.toJSON(err).bytes).to.eq('0005');
  });
});

describe('CLValueResult inner type check', () => {
  it('rejects an inner value whose nested type differs', () => {
    expect(() =>
      CLValue.newCLResult(
        new CLTypeList(CLTypeUInt8),
        CLTypeUInt8,
        CLValue.newCLList(CLTypeString, []),
        true
      )
    ).to.throw(Error);
  });
});

describe('CLValueResult decode cost', () => {
  const tree = (depth: number): unknown =>
    depth === 0
      ? 'U8'
      : { Tuple3: [tree(depth - 1), tree(depth - 1), tree(depth - 1)] };

  it('does not re-serialize a large inner type for every decoded element', () => {
    const n = 2000;
    const clType = { List: { Result: { ok: { Option: tree(8) }, err: 'U8' } } };
    const hexCount = n
      .toString(16)
      .padStart(8, '0')
      .match(/../g)!
      .reverse()
      .join('');
    const bytes = hexCount + '0100'.repeat(n);
    const start = Date.now();
    const v = CLValueParser.fromJSON({ cl_type: clType, bytes } as any);
    expect(Date.now() - start).to.be.lessThan(2000);
    expect(v.list!.size()).to.equal(n);
  });
});
