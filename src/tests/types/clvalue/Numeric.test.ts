import { expect } from 'vitest';

import {
  CLTypeInt64,
  CLTypeUInt32,
  CLTypeUInt64,
  CLTypeUInt8,
  CLValueParser,
  CLValueUInt32,
  CLValue,
  CLValueUInt512,
  CLValueUInt128,
  CLValueUInt256
} from '../../../types';

const MAX_I64 = '9223372036854775807';
const MAX_U8 = 255;
const MAX_U32 = 4294967295;
const MAX_U64 = '18446744073709551615';

describe('Numeric implementation tests', () => {
  it('Numeric value() should return proper value', () => {
    const num = new CLValueUInt32(10);
    expect(num.toNumber()).to.be.eq(10);
  });

  it('Numeric clType() should return proper type', () => {
    const num = CLValue.newCLUInt128(20000);
    expect(num.getType().toString()).to.be.eq('U128');
  });

  it('CLI32 do proper toBytes()/fromBytes()', () => {
    const num1 = CLValue.newCLUInt32(10);
    const num1bytes = num1.bytes();

    const num2 = CLValue.newCLUInt32(1);
    const num2bytes = num2.bytes();

    expect(
      CLValueParser.fromBytesByType(num1bytes, CLTypeUInt32).result
    ).to.be.deep.eq(num1);
    expect(
      CLValueParser.fromBytesByType(num2bytes, CLTypeUInt32).result
    ).to.be.deep.eq(num2);
  });

  it('CLI64 do proper toBytes()/fromBytes()', () => {
    const num1 = CLValue.newCLInt64(10);
    const num1bytes = num1.bytes();

    const num2 = CLValue.newCLInt64(MAX_I64);
    const num2bytes = num2.bytes();

    expect(
      CLValueParser.fromBytesByType(num1bytes, CLTypeInt64).result
    ).to.be.deep.eq(num1);
    expect(
      CLValueParser.fromBytesByType(num2bytes, CLTypeInt64).result
    ).to.be.deep.eq(num2);
  });

  it('CLU8 do proper toBytes()/fromBytes()', () => {
    const num1 = CLValue.newCLUint8(MAX_U8);
    const num1bytes = num1.bytes();

    expect(
      CLValueParser.fromBytesByType(num1bytes, CLTypeUInt8).result
    ).to.be.deep.eq(num1);
  });

  it('CLU32 do proper toBytes()/fromBytes()', () => {
    const num1 = CLValue.newCLUInt32(MAX_U32);
    const num1bytes = num1.bytes();

    expect(
      CLValueParser.fromBytesByType(num1bytes, CLTypeUInt32).result
    ).to.be.deep.eq(num1);
  });

  it('CLU64 do proper toBytes()/fromBytes()', () => {
    const num1 = CLValue.newCLUint64(MAX_U64);
    const num1bytes = num1.bytes();

    expect(
      CLValueParser.fromBytesByType(num1bytes, CLTypeUInt64).result
    ).to.be.deep.eq(num1);
  });

  it('CLU64 toJSON() / fromJSON()', () => {
    const num1 = CLValue.newCLUint64(MAX_U64);
    const num1JSON = CLValueParser.toJSON(num1);
    const expectedJson = JSON.parse(
      '{"bytes":"ffffffffffffffff","cl_type":"U64"}'
    );

    expect(num1JSON).to.be.deep.eq(expectedJson);
    expect(CLValueParser.fromJSON(expectedJson)).to.be.deep.eq(num1);
  });

  describe('big uint exact bytes', () => {
    const roundTrip = (cl_type: unknown, bytes: string) =>
      CLValueParser.toJSON(CLValueParser.fromJSON({ cl_type, bytes } as any))
        .bytes;

    it('keeps a padded U512', () => {
      const v = CLValueParser.fromJSON({ cl_type: 'U512', bytes: '020500' });
      expect(v.toString()).to.be.eq('5');
      expect(CLValueParser.toJSON(v).bytes).to.be.eq('020500');
    });

    it('keeps the [1,0] zero mid-buffer', () => {
      expect(roundTrip({ Tuple2: ['U512', 'U8'] }, '010007')).to.be.eq(
        '010007'
      );
    });

    it('leaves canonical U512 unchanged', () => {
      expect(roundTrip('U512', '0105')).to.be.eq('0105');
      expect(roundTrip('U512', '00')).to.be.eq('00');
    });

    it('keeps padded U128 and U256', () => {
      expect(roundTrip('U128', '020500')).to.be.eq('020500');
      expect(roundTrip('U256', '020500')).to.be.eq('020500');
    });

    it('does not capture the remainder', () => {
      const { result, bytes } = CLValueUInt512.fromBytes(
        Uint8Array.from([1, 5, 0xff])
      );
      expect(Buffer.from(result.bytes()).toString('hex')).to.be.eq('0105');
      expect(Array.from(bytes)).to.be.deep.eq([0xff]);
    });

    it('copies the consumed bytes from the source', () => {
      const src = Uint8Array.from([2, 5, 0]);
      const { result } = CLValueUInt512.fromBytes(src);
      src.fill(0);
      expect(Buffer.from(result.bytes()).toString('hex')).to.be.eq('020500');
    });

    it('serializes a constructed U512 canonically', () => {
      expect(
        Buffer.from(CLValue.newCLUInt512(5).bytes()).toString('hex')
      ).to.be.eq('0105');
    });

    it('rejects an over-width prefix', () => {
      expect(() =>
        CLValueUInt128.fromBytes(
          Uint8Array.from([17, ...new Array(17).fill(0)])
        )
      ).to.throw();
      expect(() =>
        CLValueUInt256.fromBytes(
          Uint8Array.from([33, ...new Array(33).fill(0)])
        )
      ).to.throw();
    });

    it('accepts U512 max and rejects wider values', () => {
      expect(() =>
        CLValueUInt512.fromJSON((2n ** 512n - 1n).toString())
      ).not.to.throw();
      expect(() => CLValueUInt512.fromJSON((2n ** 512n).toString())).to.throw(
        'CLValueUInt512.fromJSON:'
      );
      expect(() => CLValueUInt512.fromJSON((2n ** 600n).toString())).to.throw(
        'CLValueUInt512.fromJSON:'
      );
    });

    it('still rejects negative and fractional U512', () => {
      expect(() => CLValueUInt512.fromJSON('-1')).to.throw();
      expect(() => CLValueUInt512.fromJSON(1.5)).to.throw();
    });
  });
});

describe('big uint constructor originalBytes', () => {
  const classes = [
    ['U128', CLValueUInt128],
    ['U256', CLValueUInt256],
    ['U512', CLValueUInt512]
  ] as const;

  for (const [name, Ctor] of classes) {
    it(`writes the value, not ${name} bytes that encode a different one`, () => {
      expect(new Ctor(1000, Uint8Array.of(1, 9)).bytes()).to.deep.eq(
        Uint8Array.of(2, 0xe8, 0x03)
      );
    });

    it(`writes the value when the ${name} length prefix does not match`, () => {
      expect(new Ctor(5, Uint8Array.of(2, 5)).bytes()).to.deep.eq(
        Uint8Array.of(1, 5)
      );
      expect(new Ctor(5, Uint8Array.of(1, 5, 0)).bytes()).to.deep.eq(
        Uint8Array.of(1, 5)
      );
    });

    it(`keeps a non-canonical ${name} encoding of the same value`, () => {
      expect(new Ctor(0, Uint8Array.of(1, 0)).bytes()).to.deep.eq(
        Uint8Array.of(1, 0)
      );
      expect(new Ctor(5, Uint8Array.of(2, 5, 0)).bytes()).to.deep.eq(
        Uint8Array.of(2, 5, 0)
      );
    });

    it(`copies the ${name} bytes it is given`, () => {
      const source = Uint8Array.of(1, 5);
      const v = new Ctor(5, source);
      source[1] = 9;
      expect(v.bytes()).to.deep.eq(Uint8Array.of(1, 5));
    });
  }
});

describe('decoded big uint bytes() isolation', () => {
  for (const clType of ['U128', 'U256', 'U512']) {
    it(`does not let a caller change a decoded ${clType} encoding`, () => {
      const v = CLValueParser.fromJSON({ cl_type: clType, bytes: '020500' });
      const out = v.bytes();
      out[1] = 9;
      expect(CLValueParser.toJSON(v).bytes).to.be.eq('020500');
    });
  }
});

describe('big uint from a Buffer', () => {
  for (const [name, Ctor, fromBytes] of [
    ['U128', CLValueUInt128, (b: Uint8Array) => CLValueUInt128.fromBytes(b)],
    ['U256', CLValueUInt256, (b: Uint8Array) => CLValueUInt256.fromBytes(b)],
    ['U512', CLValueUInt512, (b: Uint8Array) => CLValueUInt512.fromBytes(b)]
  ] as const) {
    it(`keeps a ${name} built from a Buffer consistent and leaves the Buffer intact`, () => {
      const input = Buffer.from([2, 5, 0]);
      const v = new Ctor(5, input);
      expect(Buffer.from(v.bytes()).toString('hex')).to.eq('020500');
      expect(input.toString('hex')).to.eq('020500');
    });

    it(`keeps the bytes of a ${name} decoded from a Buffer and leaves the Buffer intact`, () => {
      const input = Buffer.from([2, 5, 0, 7]);
      const { result, bytes } = fromBytes(input);
      expect(result.toString()).to.eq('5');
      expect(Buffer.from(result.bytes()).toString('hex')).to.eq('020500');
      expect(Array.from(bytes)).to.deep.eq([7]);
      input[1] = 9;
      expect(Buffer.from(result.bytes()).toString('hex')).to.eq('020500');
    });
  }
});
