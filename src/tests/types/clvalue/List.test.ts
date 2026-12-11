import { expect } from 'vitest';
import { BigNumber } from '@ethersproject/bignumber';
import { concat } from '@ethersproject/bytes';

import {
  CLTypeBool,
  CLTypeList,
  CLTypeAny,
  CLTypeParser,
  CLValueParser,
  Conversions,
  CLTypeUInt32,
  CLTypeUInt8,
  CLTypeString,
  CLValueList,
  CLValue,
  CLTypeDynamic,
  CLTypeUInt64,
  CLTypeByteArray,
  CLTypeTuple1,
  CLTypeUnit,
  TypeID,
  toBytesU32
} from '../../../types';

describe('CLValueList', () => {
  let typeList: CLTypeList;
  let clValueList: CLValueList;
  let element1: CLValue;
  let element2: CLValue;

  beforeEach(() => {
    typeList = new CLTypeList(new CLTypeList(CLTypeUInt32));
    element1 = CLValue.newCLUInt32(BigNumber.from(1));
    element2 = CLValue.newCLUInt32(BigNumber.from(2));
    clValueList = new CLValueList(typeList, [element1, element2]);
  });

  it('should initialize with type and elements', () => {
    expect(clValueList.type).to.equal(typeList);
    expect(clValueList.elements).to.deep.equal([element1, element2]);
  });

  it('should return correct byte representation', () => {
    const expectedBytes = concat([
      toBytesU32(2),
      element1.bytes(),
      element2.bytes()
    ]);
    expect(clValueList.bytes()).to.deep.equal(expectedBytes);
  });

  it('should return correct string representation', () => {
    expect(clValueList.toString()).to.equal('["1","2"]');
  });

  it('should return false for non-empty list when calling isEmpty()', () => {
    expect(clValueList.isEmpty()).to.be.false;
  });

  it('should return true for empty list when calling isEmpty()', () => {
    const emptyList = new CLValueList(typeList);
    expect(emptyList.isEmpty()).to.be.true;
  });

  it('should add an element to the list when calling append()', () => {
    const element3 = CLValue.newCLUInt32(BigNumber.from(3));
    clValueList.append(element3);
    expect(clValueList.elements).to.deep.equal([element1, element2, element3]);
  });

  it('should remove an element at specified index when calling remove()', () => {
    clValueList.remove(0);
    expect(clValueList.elements).to.deep.equal([element2]);
  });

  it('should remove and return the last element when calling pop()', () => {
    const lastElement = clValueList.pop();
    expect(lastElement).to.equal(element2);
    expect(clValueList.elements).to.deep.equal([element1]);
  });

  it('should return correct number of elements when calling size()', () => {
    expect(clValueList.size()).to.equal(2);
  });

  it('should set the element at specified index when calling set()', () => {
    const element3 = CLValue.newCLUInt32(BigNumber.from(3));
    clValueList.set(1, element3);
    expect(clValueList.elements[1]).to.equal(element3);
  });

  it('should throw error if index is out of bounds in set()', () => {
    const element3 = CLValue.newCLUInt32(BigNumber.from(3));
    expect(() => clValueList.set(2, element3)).to.throw(
      'List index out of bounds.'
    );
  });

  it('should return the element at specified index when calling get()', () => {
    expect(clValueList.get(1)).to.equal(element2);
  });

  it('should throw error if index is out of bounds in get()', () => {
    expect(() => clValueList.get(2)).to.throw('List index out of bounds.');
  });

  it('should return JSON representation of the list when calling toJSON()', () => {
    expect(clValueList.toJSON()).to.deep.equal(['1', '2']);
  });

  it('should create a CLValue instance with a List value when calling newCLList()', () => {
    const newList = CLValue.newCLList(CLTypeUInt32);
    expect(newList.list).to.be.instanceOf(CLValueList);
  });
});

describe('CLValueList with boolean values', () => {
  let boolTypeList: CLTypeList;
  let clValueBoolList: CLValueList;
  let trueElement: CLValue;
  let falseElement: CLValue;

  beforeEach(() => {
    boolTypeList = new CLTypeList(CLTypeBool);
    trueElement = CLValue.newCLValueBool(true);
    falseElement = CLValue.newCLValueBool(false);
    clValueBoolList = new CLValueList(boolTypeList, [
      trueElement,
      falseElement
    ]);
  });

  it('should initialize with type and boolean elements', () => {
    expect(clValueBoolList.type).to.equal(boolTypeList);
    expect(clValueBoolList.elements).to.deep.equal([trueElement, falseElement]);
  });

  it('should return correct byte representation for boolean list', () => {
    const expectedBytes = concat([
      toBytesU32(2),
      trueElement.bytes(),
      falseElement.bytes()
    ]);
    expect(clValueBoolList.bytes()).to.deep.equal(expectedBytes);
  });

  it('should return correct string representation for boolean list', () => {
    expect(clValueBoolList.toString()).to.equal('["true","false"]');
  });

  it('should add a boolean element to the list when calling append()', () => {
    const newElement = CLValue.newCLValueBool(true);
    clValueBoolList.append(newElement);
    expect(clValueBoolList.elements).to.deep.equal([
      trueElement,
      falseElement,
      newElement
    ]);
  });

  it('should remove and return the last boolean element when calling pop()', () => {
    const lastElement = clValueBoolList.pop();
    expect(lastElement).to.equal(falseElement);
    expect(clValueBoolList.elements).to.deep.equal([trueElement]);
  });

  it('should throw error if index is out of bounds in set() for boolean list', () => {
    const newElement = CLValue.newCLValueBool(false);
    expect(() => clValueBoolList.set(2, newElement)).to.throw(
      'List index out of bounds.'
    );
  });

  it('should construct a CLValueList from byte representation of booleans', () => {
    const bytes = concat([
      toBytesU32(2),
      trueElement.bytes(),
      falseElement.bytes()
    ]);
    const parsedList = CLValueList.fromBytes(bytes, boolTypeList);

    expect(parsedList.result.elements.length).to.equal(2);
    expect(parsedList.result.elements[0].toString()).to.equal('true');
    expect(parsedList.result.elements[1].toString()).to.equal('false');
  });
});

describe('CLValueList.fromBytes bounds', () => {
  const hex = (h: string) => Conversions.decodeBase16(h);
  const parse = (clType: any, bytes: string) =>
    CLValueParser.fromJSON({ cl_type: clType, bytes });

  it('rejects a List<U8> count the input cannot hold, within 100 ms', () => {
    const start = Date.now();
    expect(() => parse({ List: 'U8' }, 'ffffffff')).toThrow(
      /^CLValueList\.fromBytes:/
    );
    expect(Date.now() - start).toBeLessThan(100);
  });

  it('rejects a zero-width element list with a huge count, within 100 ms', () => {
    const start = Date.now();
    expect(() => parse({ List: { ByteArray: 0 } }, 'ffffffff00')).toThrow(
      /^CLValueList\.fromBytes:/
    );
    expect(Date.now() - start).toBeLessThan(100);
  });

  it('rejects a count over the minimum encoded size', () => {
    expect(() => parse({ List: 'U512' }, '030000000000')).toThrow(
      /^CLValueList\.fromBytes:/
    );
  });

  it('throws on a truncated List<U32>', () => {
    expect(() =>
      parse({ List: 'U32' }, '02000000' + '07000000' + '0800')
    ).toThrow();
  });

  it('parses a valid List<U8>', () => {
    const v = parse({ List: 'U8' }, '020000000708');
    expect(v.list!.size()).toBe(2);
    expect(v.list!.get(0).ui8!.toNumber()).toBe(7);
    expect(v.list!.get(1).ui8!.toNumber()).toBe(8);
    expect(CLValueParser.toJSON(v).bytes).toBe('020000000708');
  });

  it('parses an empty List<U8>', () => {
    expect(parse({ List: 'U8' }, '00000000').list!.size()).toBe(0);
  });

  it('parses an empty List<Unit>', () => {
    expect(parse({ List: 'Unit' }, '00000000').list!.size()).toBe(0);
  });

  it('rejects a non-zero count of zero-width elements', () => {
    expect(() => parse({ List: 'Unit' }, '03000000')).toThrow(
      /^CLValueList\.fromBytes:/
    );
  });

  it('parses a nested List<List<U8>>', () => {
    const v = parse(
      { List: { List: 'U8' } },
      '02000000' + '0100000007' + '00000000'
    );
    expect(v.list!.size()).toBe(2);
    expect(v.list!.get(0).list!.size()).toBe(1);
    expect(v.list!.get(0).list!.get(0).ui8!.toNumber()).toBe(7);
    expect(v.list!.get(1).list!.size()).toBe(0);
  });

  it('keeps List<Any> to one element over all bytes, within 100 ms', () => {
    const start = Date.now();
    const { result, bytes } = CLValueList.fromBytes(
      hex('ffffffff'),
      new CLTypeList(CLTypeAny)
    );
    expect(result.size()).toBe(1);
    expect(Conversions.encodeBase16(result.get(0).any!.bytes())).toBe(
      'ffffffff'
    );
    expect(bytes.length).toBe(0);
    expect(Date.now() - start).toBeLessThan(100);
  });
});

describe('CLValue.newCLList and display', () => {
  it('throws on an element of the wrong type', () => {
    expect(() =>
      CLValue.newCLList(CLTypeUInt8, [CLValue.newCLString('x')])
    ).to.throw(/^CLValue\.newCLList:/);
  });

  it('accepts a nested list of the declared element type', () => {
    expect(() =>
      CLValue.newCLList(new CLTypeList(CLTypeUInt8), [
        CLValue.newCLList(CLTypeUInt8, [CLValue.newCLUint8(1)])
      ])
    ).not.to.throw();
  });

  it('escapes elements in toString', () => {
    const l = CLValue.newCLList(CLTypeString, [CLValue.newCLString('a","b')]);
    expect(l.list!.toString()).to.equal('["a\\",\\"b"]');
  });

  it('keeps plain toString unchanged', () => {
    const l = CLValue.newCLList(CLTypeString, [
      CLValue.newCLString('a'),
      CLValue.newCLString('b')
    ]);
    expect(l.list!.toString()).to.equal('["a","b"]');
  });
});

describe('CLValueList with Any inside the element type', () => {
  const parse = (clType: any, bytes: string) =>
    CLValueParser.fromJSON({ cl_type: clType, bytes });

  it('parses an empty List<Any> and round-trips its count', () => {
    const v = parse({ List: 'Any' }, '00000000');
    expect(v.list!.size()).toBe(0);
    expect(CLValueParser.toJSON(v).bytes).toBe('00000000');
  });

  it('parses an empty List<Any> from a framed value', () => {
    const framed = Conversions.decodeBase16('04000000' + '00000000' + '0e15');
    const { result, bytes } = CLValueParser.fromBytesWithType(framed);
    expect(result.list!.size()).toBe(0);
    expect(bytes.length).toBe(0);
  });

  it('keeps the bytes after an empty List<Any> for the next element', () => {
    const v = parse({ Tuple2: [{ List: 'Any' }, 'U8'] }, '0000000007');
    expect(v.tuple2!.inner2.ui8!.toNumber()).toBe(7);
  });

  it('parses a List of Tuple1<Any>', () => {
    const hex = '01000000' + 'aabb';
    const v = parse({ List: { Tuple1: ['Any'] } }, hex);
    expect(v.list!.size()).toBe(1);
    expect(CLValueParser.toJSON(v).bytes).toBe(hex);
  });

  it('round-trips a Tuple1<Any> list whose Any consumed the later elements', () => {
    const hex = '02000000' + 'aa';
    const v = parse({ List: { Tuple1: ['Any'] } }, hex);
    expect(v.list!.size()).toBe(1);
    expect(CLValueParser.toJSON(v).bytes).toBe(hex);
  });

  it('throws when the type holds Any but no Any value consumed the input', () => {
    expect(() =>
      parse(
        { List: { Tuple2: ['String', { Option: 'Any' }] } },
        '02000000' + '05000000' + '6162636465' + '00'
      )
    ).toThrow();
  });

  it('sizes a Dynamic element type by its type tag', () => {
    const { result } = CLValueList.fromBytes(
      Conversions.decodeBase16('02000000' + '05' + '05'),
      new CLTypeList(new CLTypeDynamic(TypeID.U64, CLTypeUInt64))
    );
    expect(result.size()).toBe(2);
  });
});

describe('CLValueList running out of input', () => {
  it('throws when a list runs out mid-list past the count bound', () => {
    expect(() =>
      CLValueParser.fromJSON({
        cl_type: { List: 'U512' },
        bytes: '02000000020500'
      })
    ).toThrow();
  });
});

describe('CLValueList with URef elements', () => {
  const A = 'aa'.repeat(32);
  const B = 'bb'.repeat(32);

  it('List<URef> round-trips', () => {
    const json = {
      cl_type: { List: 'URef' },
      bytes: '02000000' + A + '07' + B + '01'
    };
    const value = CLValueParser.fromJSON(json);
    expect(value.list!.elements).to.have.length(2);
    expect(CLValueParser.toJSON(value)!.bytes).to.eq(json.bytes);
  });

  it('List<Key> with a URef key then a Hash key', () => {
    const json = {
      cl_type: { List: 'Key' },
      bytes: '02000000' + '02' + A + '07' + '01' + B
    };
    const value = CLValueParser.fromJSON(json);
    expect(value.list!.elements).to.have.length(2);
    expect(CLValueParser.toJSON(value)!.bytes).to.eq(json.bytes);
  });
});

describe('CLValueList decoding time over a wide element type', () => {
  it('does not re-walk the element type for every nested list', () => {
    const tree = (d: number): any =>
      d === 0 ? 'U8' : { Tuple3: [tree(d - 1), tree(d - 1), tree(d - 1)] };
    const type = CLTypeParser.fromInterface({
      List: { List: { Option: tree(8) } }
    });
    const n = 4000;
    const bytes = new Uint8Array(4 + n * 5);
    new DataView(bytes.buffer).setUint32(0, n, true);
    for (let i = 0; i < n; i++) bytes[4 + i * 5] = 1;

    const start = performance.now();
    const { result } = CLValueParser.fromBytesByType(bytes, type);
    expect(performance.now() - start).to.be.lessThan(1500);
    expect(result.list!.size()).to.equal(n);
  }, 60000);
});

describe('CLValueList decoding after its type is edited', () => {
  it('recomputes the minimum element size after the element type is edited', () => {
    const element = new CLTypeByteArray(2);
    const type = new CLTypeList(element);
    CLValueParser.fromBytesByType(Uint8Array.of(1, 0, 0, 0, 7, 8), type);

    element.size = 1;
    const { result } = CLValueParser.fromBytesByType(
      Uint8Array.of(1, 0, 0, 0, 7),
      type
    );
    expect(result.list!.size()).to.equal(1);
  });

  it('keeps the zero-width guard after an Any inside the element type is replaced', () => {
    const element = new CLTypeTuple1(CLTypeAny);
    const type = new CLTypeList(element);
    CLValueParser.fromBytesByType(Uint8Array.of(1, 0, 0, 0, 7), type);

    element.inner = CLTypeUnit;
    expect(() =>
      CLValueParser.fromBytesByType(Uint8Array.of(100, 0, 0, 0), type)
    ).toThrow(/zero-width/);
  });
});
