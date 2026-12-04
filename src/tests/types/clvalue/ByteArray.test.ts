import { expect } from 'vitest';
import {
  CLValueByteArray,
  CLValue,
  CLValueParser,
  CLTypeByteArray
} from '../../../types';

describe('CLByteArray', () => {
  it('Should be able to return proper value by calling .value()', () => {
    const arr8 = new Uint8Array([21, 31]);
    const myHash = new CLValueByteArray(arr8);

    expect(myHash.bytes()).to.be.deep.eq(arr8);
  });

  it('Should be able to return proper byte array by calling toBytes() / fromBytes()', () => {
    const expectedBytes = Uint8Array.from(Array(32).fill(42));
    const hash = CLValue.newCLByteArray(expectedBytes);
    const bytes = hash.bytes();

    expect(bytes).to.deep.eq(expectedBytes);
    expect(
      CLValueParser.fromBytesByType(bytes, new CLTypeByteArray(32)).result
    ).to.deep.eq(hash);
  });

  it('toJson() / fromJson()', () => {
    const bytes = Uint8Array.from(Array(32).fill(42));
    const hash = CLValue.newCLByteArray(bytes);
    const json = CLValueParser.toJSON(hash);
    const expectedJson = JSON.parse(
      '{"bytes":"2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a","cl_type":{"ByteArray":32}}'
    );

    expect(json).to.deep.eq(expectedJson);
    expect(CLValueParser.fromJSON(expectedJson)).to.deep.eq(hash);
  });

  it('fromJSON() with length more than 32 bytes', () => {
    const json = {
      bytes:
        '7f8d377b97dc7fbf3a777f5ae75eb6edbe79739df9d747f86bbf3b7f7efcd37d7a7b475c7fcefb6f8d3cd7dedcf1a6bd',
      cl_type: { ByteArray: 48 }
    };

    const parsed = CLValueParser.fromJSON(json);

    expect(CLValueParser.toJSON(parsed)).to.deep.eq(json);
  });

  describe('size validation', () => {
    it('rejects short input', () => {
      expect(() =>
        CLValueParser.fromJSON({
          cl_type: { ByteArray: 32 },
          bytes: '0102030405'
        })
      ).toThrow(/CLValueByteArray\.fromBytes:/);
    });

    it('accepts exact input', () => {
      const v = CLValueParser.fromJSON({
        cl_type: { ByteArray: 2 },
        bytes: 'abcd'
      });
      expect(CLValueParser.toJSON(v).bytes).to.eq('abcd');
    });

    it('accepts zero size', () => {
      const v = CLValueParser.fromJSON({
        cl_type: { ByteArray: 0 },
        bytes: ''
      });
      expect(v.bytes().length).to.eq(0);
    });

    it.each([-1, 32.5, 2 ** 32])('fromJSON rejects size %s', size => {
      expect(() => CLTypeByteArray.fromJSON(size)).toThrow(/CLTypeByteArray:/);
    });

    it('constructs at max u32', () => {
      expect(() => new CLTypeByteArray(2 ** 32 - 1)).not.toThrow();
    });

    it('constructor rejects negative size', () => {
      expect(() => new CLTypeByteArray(-1)).toThrow(/CLTypeByteArray:/);
    });

    it('rejects short element inside a list', () => {
      expect(() =>
        CLValueParser.fromJSON({
          cl_type: { List: { ByteArray: 4 } },
          bytes: '02000000' + 'aabbccdd' + 'eeff'
        })
      ).toThrow(Error);
    });
  });
});
