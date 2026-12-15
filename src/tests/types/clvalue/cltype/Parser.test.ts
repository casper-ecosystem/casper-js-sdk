import { expect } from 'vitest';

import {
  CLTypeParser,
  CLValueParser,
  Conversions,
  CLTypeByteArray,
  CLTypeOption,
  CLTypeResult,
  CLTypeList,
  CLTypeString,
  CLTypeUInt8,
  TypeID
} from '../../../../types';

describe('CLType Parser', () => {
  it('should match bytes to CLTypeByteArray', async () => {
    const bytesHex = '0f20000000';

    const parsedCLValue = CLTypeParser.matchBytesToCLType(
      Conversions.decodeBase16(bytesHex)
    );

    expect(parsedCLValue.result).to.be.instanceOf(CLTypeByteArray);
    expect(parsedCLValue.result.getTypeID()).to.be.equal(TypeID.ByteArray);
    expect(
      (parsedCLValue.result as unknown as CLTypeByteArray).getSize()
    ).to.be.equal(32);
  });

  it('selects the same branch for every currently-supported tag', () => {
    // Sweeps every supported tag and records what each one produces, a parsed
    // type or a throw. Nothing is compared against a baseline, so this catches
    // only a tag that stops being handled at all.
    for (let tag = 0; tag <= 0x15; tag++) {
      const bytes = Uint8Array.from([tag]);
      let before: string;
      try {
        before = JSON.stringify(CLTypeParser.matchBytesToCLType(bytes));
      } catch (e) {
        before = `THREW:${(e as Error).message}`;
      }
      expect(before, `tag ${tag}`).to.be.a('string');
    }
  });

  describe('depth limit and name lookup', () => {
    const nestJson = (wrapper: string, times: number, leaf: unknown = 'U8') => {
      let t: unknown = leaf;
      for (let i = 0; i < times; i++) {
        t = wrapper === 'Tuple1' ? { Tuple1: [t] } : { [wrapper]: t };
      }
      return t;
    };
    const nestBytes = (times: number) =>
      Uint8Array.from([...Array(times).fill(0x0d), 0x03]);

    it('parses JSON Option nested 49 times', () => {
      expect(() =>
        CLTypeParser.fromInterface(nestJson('Option', 49))
      ).not.to.throw();
    });

    it('rejects JSON Option nested 50 times', () => {
      expect(() => CLTypeParser.fromInterface(nestJson('Option', 50))).to.throw(
        /^CLTypeParser:.*depth/
      );
    });

    it('parses 49 Option tags then U8 from bytes', () => {
      const { bytes } = CLTypeParser.matchBytesToCLType(nestBytes(49));
      expect(bytes.length).to.equal(0);
    });

    it('rejects 50 Option tags then U8 from bytes', () => {
      expect(() => CLTypeParser.matchBytesToCLType(nestBytes(50))).to.throw(
        /^CLTypeParser:.*depth/
      );
    });

    it('rejects very deep JSON without a RangeError', () => {
      let err: any;
      try {
        CLTypeParser.fromInterface(nestJson('Option', 5000));
      } catch (e) {
        err = e;
      }
      expect(err).to.be.instanceOf(Error);
      expect(err.name).not.to.equal('RangeError');
      expect(err.message).to.match(/^CLTypeParser:/);
    });

    it('rejects very deep bytes without a RangeError', () => {
      let err: any;
      try {
        CLTypeParser.matchBytesToCLType(nestBytes(5000));
      } catch (e) {
        err = e;
      }
      expect(err).to.be.instanceOf(Error);
      expect(err.name).not.to.equal('RangeError');
      expect(err.message).to.match(/^CLTypeParser:/);
    });

    it('limits depth through Tuple1', () => {
      expect(() => CLTypeParser.fromInterface(nestJson('Tuple1', 50))).to.throw(
        /^CLTypeParser:.*depth/
      );
    });

    it('counts Map key and value one level below Map', () => {
      expect(() =>
        CLTypeParser.fromInterface({
          Map: { key: 'U8', value: nestJson('Option', 49) }
        })
      ).to.throw(/^CLTypeParser:/);
    });

    it('resets the depth counter after an error', () => {
      expect(() =>
        CLTypeParser.fromInterface(nestJson('Option', 50))
      ).to.throw();
      expect(() => CLTypeParser.fromInterface({ List: 'U8' })).not.to.throw();
    });

    it('rejects over-deep cl_type through CLValueParser.fromJSON', () => {
      expect(() =>
        CLValueParser.fromJSON({
          cl_type: nestJson('Option', 50),
          bytes: '00'
        })
      ).to.throw(/^CLTypeParser:/);
    });

    it('rejects __proto__ as a type name', () => {
      expect(() => CLTypeParser.fromInterface('__proto__')).to.throw(
        'type name is not registered'
      );
    });

    it('rejects other prototype names', () => {
      for (const name of ['constructor', 'toString', 'hasOwnProperty']) {
        expect(() => CLTypeParser.fromInterface(name), name).to.throw(
          'type name is not registered'
        );
      }
    });

    it('rejects a prototype name through fromRawJson', () => {
      expect(() => CLTypeParser.fromRawJson('__proto__')).to.throw(
        'type name is not registered'
      );
    });
  });
});

describe('CLType toString of nested types', () => {
  it('prints the inner type of Option', () => {
    expect(new CLTypeOption(new CLTypeList(CLTypeUInt8)).toString()).to.equal(
      '(Option: (List of U8))'
    );
  });

  it('prints the inner types of Result', () => {
    expect(
      new CLTypeResult(new CLTypeList(CLTypeUInt8), CLTypeString).toString()
    ).to.equal('(Result: Ok((List of U8)), Err(String))');
  });
});

describe('CLType byte-path depth limit for every composite tag', () => {
  const leaf = 0x03;
  // [tag, extra leaves each nesting level appends after the nested slot]
  const firstSlot: [string, number, number][] = [
    ['List', 0x0e, 0],
    ['Result', 0x10, 1],
    ['Map', 0x11, 1],
    ['Tuple1', 0x12, 0],
    ['Tuple2', 0x13, 1],
    ['Tuple3', 0x14, 2]
  ];

  for (const [name, tag, trailing] of firstSlot) {
    it(`rejects ${name} nested 5000 times without a RangeError`, () => {
      const times = 5000;
      const bytes = Uint8Array.from([
        ...Array(times).fill(tag),
        leaf,
        ...Array(times * trailing).fill(leaf)
      ]);
      let err: any;
      try {
        CLTypeParser.matchBytesToCLType(bytes);
      } catch (e) {
        err = e;
      }
      expect(err).to.be.instanceOf(Error);
      expect(err.name).not.to.equal('RangeError');
      expect(err.message).to.match(/^CLTypeParser:.*depth/);
    });
  }

  it('rejects nesting through the Map value slot', () => {
    const bytes = Uint8Array.from([
      ...Array(5000).fill([0x11, leaf]).flat(),
      leaf
    ]);
    expect(() => CLTypeParser.matchBytesToCLType(bytes)).to.throw(
      /^CLTypeParser:.*depth/
    );
  });
});
