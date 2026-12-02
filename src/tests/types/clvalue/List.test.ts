import { expect } from 'vitest';
import { BigNumber } from '@ethersproject/bignumber';
import { concat } from '@ethersproject/bytes';

import {
  CLTypeBool,
  CLTypeList,
  CLTypeAny,
  CLValueParser,
  Conversions,
  CLTypeUInt32,
  CLTypeUInt8,
  CLTypeString,
  CLValueList,
  CLValue,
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
