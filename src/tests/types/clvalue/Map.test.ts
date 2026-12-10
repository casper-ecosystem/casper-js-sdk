import { expect } from 'vitest';

import {
  CLValueMap,
  CLTypeBool,
  CLTypeInt32,
  CLTypeMap,
  CLTypeString,
  CLTypeList,
  CLTypeUInt8,
  CLTypeKey,
  Conversions,
  Key,
  CLValueParser,
  CLValue
} from '../../../types';

describe('CLValue CLMap implementation', () => {
  it('Maps should return proper clType', () => {
    const mapType = new CLTypeMap(CLTypeBool, CLTypeBool);
    const testMap = new CLValueMap(mapType);
    testMap.append(CLValue.newCLValueBool(true), CLValue.newCLValueBool(false));

    expect(testMap.toString()).to.be.eq('("true"="false")');
  });

  it('Should be able to create Map with proper values - correct by construction', () => {
    const myKey = CLValue.newCLString('ABC');
    const myVal = CLValue.newCLInt32(123);
    const mapType = new CLTypeMap(CLTypeString, CLTypeInt32);
    const testMap = new CLValueMap(mapType);
    testMap.append(myKey, myVal);

    expect(testMap).to.be.an.instanceof(CLValueMap);
  });

  it('Should be able to return proper values by calling .get() on Map', () => {
    const myKey = CLValue.newCLString('ABC');
    const myVal = CLValue.newCLInt32(10);
    const mapType = new CLTypeMap(CLTypeString, CLTypeInt32);
    const testMap = new CLValueMap(mapType);
    testMap.append(myKey, myVal);

    expect(testMap.get('ABC')).to.be.deep.eq(myVal);
    expect(testMap.get('ABC')?.i32?.toNumber()).to.be.deep.eq(
      myVal.i32?.toNumber()
    );
  });

  it('Get() should return undefined on non-existing key', () => {
    const mapType = new CLTypeMap(CLTypeString, CLTypeInt32);
    const testMap = new CLValueMap(mapType);

    expect(testMap.get('DEF')).to.be.deep.eq(undefined);
  });

  it('Should able to create empty Map by providing type', () => {
    const mapType = new CLTypeMap(CLTypeString, CLTypeString);
    const testMap = new CLValueMap(mapType);
    const len = testMap.length();

    expect(len).to.equal(0);
  });

  it('fromBytes() / toBytes()', () => {
    const myKey = CLValue.newCLString('ABC');
    const myVal = CLValue.newCLInt32(10);
    const clValueMap = CLValue.newCLMap(CLTypeString, CLTypeInt32);
    clValueMap.map?.append(myKey, myVal);

    const bytes = clValueMap.bytes();
    const fromBytes = CLValueParser.fromBytesByType(
      bytes,
      clValueMap.type
    ).result;

    expect(fromBytes).to.be.deep.eq(clValueMap);
  });

  it('fromJSON() / toJSON()', () => {
    const myKey = CLValue.newCLString('ABC');
    const myVal = CLValue.newCLInt32(10);
    const clValueMap = CLValue.newCLMap(CLTypeString, CLTypeInt32);
    clValueMap.map?.append(myKey, myVal);

    const json = CLValueParser.toJSON(clValueMap);
    const expectedJson = JSON.parse(
      '{"bytes":"01000000030000004142430a000000","cl_type":{"Map":{"key":"String","value":"I32"}}}'
    );

    const fromJson = CLValueParser.fromJSON(expectedJson);

    expect(fromJson).to.be.deep.eq(clValueMap);
    expect(json).to.be.deep.eq(expectedJson);
    expect(fromJson.map?.get('ABC')?.i32?.toNumber()).to.be.deep.eq(
      myVal.i32?.toNumber()
    );
  });
});

describe('CLValueMap.fromBytes bounds', () => {
  const parse = (clType: any, bytes: string) =>
    CLValueParser.fromJSON({ cl_type: clType, bytes });

  it('rejects a huge Map<U8,U8> count, within 100 ms', () => {
    const start = Date.now();
    expect(() =>
      parse({ Map: { key: 'U8', value: 'U8' } }, 'ffffffff')
    ).toThrow(/^CLValueMap\.fromBytes:/);
    expect(Date.now() - start).toBeLessThan(100);
  });

  it('rejects entries whose key and value are both zero-width', () => {
    expect(() =>
      parse({ Map: { key: { ByteArray: 0 }, value: 'Unit' } }, '01000000')
    ).toThrow(/^CLValueMap\.fromBytes:/);
  });

  it('parses a map with one zero-width side', () => {
    const v = parse({ Map: { key: 'Unit', value: 'U8' } }, '01000000' + '05');
    expect(v.map!.length()).toBe(1);
    expect(CLValueParser.toJSON(v).bytes).toBe('0100000005');
  });

  it('parses a valid Map<U8,U8>', () => {
    const v = parse(
      { Map: { key: 'U8', value: 'U8' } },
      '02000000' + '0102' + '0304'
    );
    expect(v.map!.length()).toBe(2);
  });

  it('stops early when an Any inside the value type consumed every byte', () => {
    const v = parse(
      {
        Map: {
          key: 'String',
          value: { List: { Tuple2: ['String', 'Any'] } }
        }
      },
      '02000000' + '0100000061' + '01000000' + '0100000062' + 'ff'.repeat(8)
    );
    expect(v.map!.length()).toBe(1);
  });
});

describe('CLValueMap entries and types', () => {
  const parseMap = (keyType: any, hex: string) =>
    CLValueParser.fromJSON({
      cl_type: { Map: { key: keyType, value: 'U8' } },
      bytes: hex,
      parsed: null
    });

  const noneSomeHex = '02000000' + '00' + '01' + '01' + '00000000' + '02';

  it('keeps None and Some("") keys as two entries and round-trips', () => {
    const v = parseMap({ Option: 'String' }, noneSomeHex);
    expect(v.map!.length()).to.equal(2);
    expect(CLValueParser.toJSON(v).bytes).to.equal(noneSomeHex);
  });

  it('displays every entry of the None/Some("") map', () => {
    const v = parseMap({ Option: 'String' }, noneSomeHex);
    expect(v.map!.toString().match(/\(.*?\)/g)).to.have.length(2);
  });

  it('decodes a repeated key as the node does: one entry holding the last value', () => {
    const hex = '02000000' + '0101' + '0102';
    const m = parseMap('U8', hex).map!;
    expect(m.length()).to.equal(1);
    expect(m.getData()).to.have.length(1);
    expect(m.getData()[0].value()[1].ui8!.toNumber()).to.equal(2);
    expect(m.toJSON().size).to.equal(1);
    expect(m.toString().match(/\(.*?\)/g)).to.have.length(1);
    expect(m.get('1')!.ui8!.toNumber()).to.equal(2);
  });

  it('re-encodes a map with a repeated key to the bytes it was decoded from', () => {
    const hex = '03000000' + '0101' + '0202' + '0103';
    const v = parseMap('U8', hex);
    expect(CLValueParser.toJSON(v).bytes).to.equal(hex);
    expect(Conversions.encodeBase16(v.bytes())).to.equal(hex);
  });

  it('encodes its entries once a map with a repeated key is changed', () => {
    const m = parseMap('U8', '02000000' + '0101' + '0102').map!;
    expect(m.append(CLValue.newCLUint8(3), CLValue.newCLUint8(3))).to.equal(
      null
    );
    expect(Conversions.encodeBase16(m.bytes())).to.equal(
      '02000000' + '0102' + '0303'
    );
  });

  it('still rejects a repeated key in append()', () => {
    const m = new CLValueMap(new CLTypeMap(CLTypeUInt8, CLTypeUInt8));
    expect(m.append(CLValue.newCLUint8(1), CLValue.newCLUint8(1))).to.equal(
      null
    );
    const err = m.append(CLValue.newCLUint8(1), CLValue.newCLUint8(2));
    expect(err).to.be.instanceOf(Error);
    expect(err!.message).to.match(/already exists/);
  });

  it('keeps the first entry for a key whose display string collides', () => {
    const v = parseMap({ Option: 'String' }, noneSomeHex);
    expect(v.map!.get('')!.ui8!.toNumber()).to.equal(1);
    expect(v.map!.getMap()['']!.ui8!.toNumber()).to.equal(1);
  });

  it('accepts a structurally equal key type', () => {
    const m = CLValue.newCLMap(new CLTypeList(CLTypeUInt8), CLTypeUInt8);
    const key = CLValue.newCLList(CLTypeUInt8, [CLValue.newCLUint8(1)]);
    expect(m.map!.append(key, CLValue.newCLUint8(1))).to.equal(null);
  });

  it('rejects a wrong value type', () => {
    const m = new CLValueMap(new CLTypeMap(CLTypeString, CLTypeUInt8));
    const err = m.append(CLValue.newCLString('k'), CLValue.newCLString('x'));
    expect(err).to.be.instanceOf(Error);
  });

  it('keeps "__proto__" as an own entry of getMap()', () => {
    const m = new CLValueMap(new CLTypeMap(CLTypeString, CLTypeUInt8));
    const val = CLValue.newCLUint8(7);
    expect(m.append(CLValue.newCLString('__proto__'), val)).to.equal(null);
    const plain = m.getMap();
    expect(Object.keys(plain)).to.deep.equal(['__proto__']);
    expect(plain['__proto__']).to.equal(val);
    expect(Object.getPrototypeOf(plain)).to.equal(Object.prototype);
  });

  it('round-trips an Any map that stops early (StoredValue fixture count)', () => {
    const bytes =
      '080000000a0000004665654368616e6765640100000003000000666565081000000046656557616c6c65744368616e676564010000000a0000006665655f77616c6c65740b0d0000004f666665724163636570746564040000000a000000636f6c6c656374696f6e0b08000000746f6b656e5f69640a070000006f6666657265720b050000006f776e65720b0d0000004f6666657243616e63656c6564030000000a000000636f6c6c656374696f6e0b08000000746f6b656e5f69640a070000006f6666657265720b0d000000546f6b656e44656c6973746564020000000a000000636f6c6c656374696f6e0b08000000746f6b656e5f69640a0b000000546f6b656e4c6973746564040000000a000000636f6c6c656374696f6e0b08000000746f6b656e5f69640a050000006f776e65720b050000007072696365080c000000546f6b656e4f666665726564050000000a000000636f6c6c656374696f6e0b08000000746f6b656e5f69640a070000006f6666657265720b05000000707269636508140000006164646974696f6e616c5f726563697069656e740d0b09000000546f6b656e536f6c64040000000a000000636f6c6c656374696f6e0b08000000746f6b656e5f69640a0500000062757965720b140000006164646974696f6e616c5f726563697069656e740d0b';
    const v = CLValueParser.fromJSON({
      cl_type: {
        Map: { key: 'String', value: { List: { Tuple2: ['String', 'Any'] } } }
      },
      bytes,
      parsed: null
    });
    expect(CLValueParser.toJSON(v).bytes).to.equal(bytes);
    expect(Conversions.encodeBase16(v.bytes())).to.equal(bytes);
  });
});

describe('CLValueMap.fromBytes running out of input', () => {
  const parse = (clType: any, bytes: string) =>
    CLValueParser.fromJSON({ cl_type: clType, bytes });

  it('throws when a map without Any runs out mid-map', () => {
    let caught: any;
    try {
      parse({ Map: { key: 'U8', value: 'U512' } }, '02000000' + '01020500');
    } catch (e) {
      caught = e;
    }
    expect(caught.message).to.match(
      /^CLValueMap\.fromBytes: Failed to parse map entry 1: /
    );
    expect(caught.cause).to.be.instanceOf(Error);
  });

  it('throws when the type holds Any but no Any value consumed the input', () => {
    expect(() =>
      parse(
        { Map: { key: 'String', value: { Option: 'Any' } } },
        '02000000' + '05000000' + '6162636465' + '00'
      )
    ).to.throw(/^CLValueMap\.fromBytes: Failed to parse map entry 1/);
  });

  it('accepts an Any nested in a tuple on a zero-width side', () => {
    const hex = '01000000' + 'aabb';
    const v = parse({ Map: { key: 'Unit', value: { Tuple1: ['Any'] } } }, hex);
    expect(v.map!.length()).to.equal(1);
    expect(CLValueParser.toJSON(v).bytes).to.equal(hex);
  });
});

describe('CLValue CLMap with URef values', () => {
  it('Map<String,URef> round-trips', () => {
    const json = {
      cl_type: { Map: { key: 'String', value: 'URef' } },
      bytes: '01000000' + '01000000' + '61' + 'aa'.repeat(32) + '07'
    };
    const value = CLValueParser.fromJSON(json);
    expect(value.map!.length()).to.eq(1);
    expect(CLValueParser.toJSON(value)!.bytes).to.eq(json.bytes);
  });
});

describe('CLValueMap with a repeated key, after a nested edit', () => {
  it('serializes an edit made to a nested value', () => {
    const value = CLValueParser.fromJSON({
      cl_type: { Map: { key: 'U8', value: { List: 'U8' } } },
      bytes: '02000000' + '01' + '010000000a' + '01' + '0100000014'
    });
    value.map!.get('1')!.list!.append(CLValue.newCLUint8(30));

    const decoded = CLValueParser.fromJSON(CLValueParser.toJSON(value));
    expect(decoded.map!.get('1')!.list!.size()).to.equal(2);
  });
});

describe('CLValueMap key identity', () => {
  it('rejects an alternate encoding of an existing big uint key in append()', () => {
    const value = CLValueParser.fromJSON({
      cl_type: { Map: { key: 'U128', value: 'U8' } },
      bytes: '01000000' + '0101' + '0a'
    });
    const sameKey = CLValueParser.fromJSON({
      cl_type: 'U128',
      bytes: '020100'
    });
    expect(value.map!.append(sameKey, CLValue.newCLUint8(20))).to.be.instanceOf(
      Error
    );
    expect(value.map!.length()).to.equal(1);
  });

  it('decodes two encodings of one big uint key as one entry and re-encodes the input', () => {
    const hex = '02000000' + '0101' + '0a' + '020100' + '14';
    const value = CLValueParser.fromJSON({
      cl_type: { Map: { key: 'U128', value: 'U8' } },
      bytes: hex
    });
    expect(value.map!.length()).to.equal(1);
    expect(value.map!.get('1')!.ui8!.toNumber()).to.equal(20);
    expect(CLValueParser.toJSON(value).bytes).to.equal(hex);
  });

  it('treats a composite key holding an alternate big uint encoding as the same key', () => {
    const hex = '02000000' + '01' + '0101' + '0a' + '01' + '020100' + '14';
    const value = CLValueParser.fromJSON({
      cl_type: { Map: { key: { Option: 'U256' }, value: 'U8' } },
      bytes: hex
    });
    expect(value.map!.length()).to.equal(1);
    expect(CLValueParser.toJSON(value).bytes).to.equal(hex);
  });
});

describe('CLValueMap identity of keys that differ only in padding', () => {
  const cases = [
    {
      kind: 'BlockGlobal',
      canonical: '1500' + '00'.repeat(31),
      alternate: '1500' + '00'.repeat(30) + '01'
    },
    {
      kind: 'RewardsHandling',
      canonical: '19' + '00'.repeat(32),
      alternate: '19' + '00'.repeat(31) + '01'
    }
  ];

  cases.forEach(({ kind, canonical, alternate }) => {
    const keyValue = (hex: string) =>
      CLValue.newCLKey(Key.fromBytes(Conversions.decodeBase16(hex)).result);

    it(`decodes two paddings of one ${kind} key as one entry, last value winning`, () => {
      const hex = '02000000' + canonical + '0a' + alternate + '14';
      const value = CLValueParser.fromJSON({
        cl_type: { Map: { key: 'Key', value: 'U8' } },
        bytes: hex
      });
      expect(value.map!.length()).to.equal(1);
      expect(
        value.map!.get(keyValue(canonical).toString())!.ui8!.toNumber()
      ).to.equal(20);
      expect(CLValueParser.toJSON(value).bytes).to.equal(hex);
    });

    it(`rejects another padding of an existing ${kind} key in append()`, () => {
      const map = new CLValueMap(new CLTypeMap(CLTypeKey, CLTypeUInt8));
      map.append(keyValue(canonical), CLValue.newCLUint8(10));
      expect(
        map.append(keyValue(alternate), CLValue.newCLUint8(20))
      ).to.be.instanceOf(Error);
      expect(map.length()).to.equal(1);
    });

    it(`treats a nested ${kind} key with other padding as the same key`, () => {
      const hex = '02000000' + '01' + canonical + '0a' + '01' + alternate + '14';
      const value = CLValueParser.fromJSON({
        cl_type: { Map: { key: { Option: 'Key' }, value: 'U8' } },
        bytes: hex
      });
      expect(value.map!.length()).to.equal(1);
      expect(CLValueParser.toJSON(value).bytes).to.equal(hex);
    });
  });
});
