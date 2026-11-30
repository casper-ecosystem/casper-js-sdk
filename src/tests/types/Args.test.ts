import { describe, it, expect } from 'vitest';
import { TypedJSON } from 'typedjson';

import {
  Args,
  CLValue,
  CLValueParser,
  NamedArg,
  deserializeArgs,
  serializeArgs
} from '../../types';
import { expectJsonRoundTrip } from '../roundtrip';

describe('Args', () => {
  const buildArgs = (): Args =>
    Args.fromMap({
      amount: CLValue.newCLUInt512(2500000000),
      name: CLValue.newCLString('casper'),
      active: CLValue.newCLValueBool(true)
    });

  it('round-trips through JSON: toJSON(fromJSON(x)) deep-equals the fixture', () => {
    const serializer = new TypedJSON(Args);
    const original = buildArgs();

    const json = JSON.parse(serializer.stringify(original));
    const parsed = expectJsonRoundTrip(serializer, json);

    expect(parsed.getByName('amount')?.ui512?.toString()).to.equal(
      '2500000000'
    );
    expect(parsed.getByName('name')?.toString()).to.equal('casper');
    expect(parsed.getByName('active')?.bool?.getValue()).to.equal(true);
  });

  it('round-trips through bytes: fromBytes(toBytes(v)) deep-equals v and re-serializes byte-identical', () => {
    const original = buildArgs();

    const bytes = original.toBytes();
    const parsed = Args.fromBytes(bytes);

    expect(parsed.getByName('amount')?.ui512?.toString()).to.equal(
      original.getByName('amount')?.ui512?.toString()
    );
    expect(parsed.getByName('name')?.toString()).to.equal(
      original.getByName('name')?.toString()
    );
    expect(parsed.getByName('active')?.bool?.getValue()).to.equal(
      original.getByName('active')?.bool?.getValue()
    );
    expect(parsed.toBytes()).to.deep.equal(bytes);
  });

  it('insert() adds a new argument that survives a byte round-trip', () => {
    const original = buildArgs();
    original.insert('note', CLValue.newCLString('hello'));

    const parsed = Args.fromBytes(original.toBytes());
    expect(parsed.getByName('note')?.toString()).to.equal('hello');
  });

  it('rejects a duplicate key when parsing from JSON', () => {
    const serializer = new TypedJSON(Args);
    const original = buildArgs();
    const json = JSON.parse(serializer.stringify(original));

    // Args serialize as [key, value] pairs, so this duplicates a key. typedjson
    // swallows the deserializer's throw and yields `undefined` instead.
    json.args.push(json.args[0]);

    expect(serializer.parse(json)).to.be.undefined;
  });

  describe('fromBytes() on a view that starts past offset 0 of its buffer', () => {
    const atOffset = (bytes: Uint8Array): Uint8Array => {
      const padded = new Uint8Array(bytes.length + 8).fill(0xaa);
      padded.set(bytes, 8);
      return padded.subarray(8);
    };

    it('NamedArg.fromBytes() reads the name and value', () => {
      const bytes = new NamedArg('x', CLValue.newCLUInt32(7)).toBytes();
      const parsed = NamedArg.fromBytes(atOffset(bytes));

      expect(parsed.name).to.equal('x');
      expect(parsed.value.ui32?.toNumber()).to.equal(7);
    });

    it('Args.fromBytes() reads every argument', () => {
      const bytes = Args.fromMap({
        a: CLValue.newCLUInt32(7),
        bb: CLValue.newCLString('hi')
      }).toBytes();

      const parsed = Args.fromBytes(atOffset(bytes));
      expect([...parsed.args.keys()]).to.deep.equal(['a', 'bb']);
      expect(parsed.toBytes()).to.deep.equal(bytes);
    });

    it('Args.fromBytes() reads a Buffer decoded from hex', () => {
      const bytes = Args.fromMap({
        a: CLValue.newCLUInt32(7),
        bb: CLValue.newCLString('hi')
      }).toBytes();

      const parsed = Args.fromBytes(
        Buffer.from(Buffer.from(bytes).toString('hex'), 'hex')
      );
      expect([...parsed.args.keys()]).to.deep.equal(['a', 'bb']);
    });
  });
});

const u512 = (n: number) => CLValueParser.toJSON(CLValue.newCLUInt512(n));
const u8 = (n: number) => CLValueParser.toJSON(CLValue.newCLUint8(n));
const AMOUNT_BYTES = [97, 109, 111, 117, 110, 116];

describe('arg names', () => {
  it('rejects a byte-array name that encodes to an existing name (ticket repro)', () => {
    expect(() =>
      deserializeArgs([
        [AMOUNT_BYTES, u512(999)],
        ['amount', u512(1)]
      ])
    ).toThrow(/^Invalid arg name: expected a string, got object$/);
  });

  it('rejects an array-wrapped name', () => {
    expect(() => deserializeArgs([[['amount'], u512(1)]])).toThrow(
      'Invalid arg name: expected a string, got object'
    );
  });

  it('rejects number and null names', () => {
    expect(() => deserializeArgs([[1, u8(1)]])).toThrow(
      'Invalid arg name: expected a string, got number'
    );
    expect(() => deserializeArgs([[null, u8(1)]])).toThrow(
      'Invalid arg name: expected a string, got object'
    );
  });

  it('rejects duplicate string names', () => {
    expect(() =>
      deserializeArgs([
        ['amount', u512(1)],
        ['amount', u512(2)]
      ])
    ).toThrow('Duplicate arg name: "amount"');
  });

  it('rejects a name with a lone surrogate', () => {
    expect(() => deserializeArgs([['a\uD800', u8(1)]])).toThrow(
      'Invalid arg name: not well-formed UTF-16'
    );
  });

  it('rejects two lone-surrogate names that would encode to the same bytes', () => {
    expect(() =>
      deserializeArgs([
        ['a\uD800', u8(1)],
        ['a\uDBFF', u8(2)]
      ])
    ).toThrow('Invalid arg name: not well-formed UTF-16');
  });

  it.each(['é', '\uFEFFx', '😀', ''])(
    'accepts %j and round-trips it byte-identically',
    name => {
      const parsed = deserializeArgs([[name, u8(1)]])!;
      expect(parsed.getByName(name)).toBeDefined();
      const again = deserializeArgs(serializeArgs(parsed, false) as any)!;
      expect(Buffer.from(again.toBytes()).toString('hex')).toBe(
        Buffer.from(parsed.toBytes()).toString('hex')
      );
    }
  );

  it('Args.toBytes() refuses a non-string key built in code', () => {
    const args = new Args(
      new Map([[AMOUNT_BYTES as any, CLValue.newCLUInt512(1)]])
    );
    expect(() => args.toBytes()).toThrow(
      'Invalid arg name: expected a string, got object'
    );
  });

  it('NamedArg.toBytesWithNamedArg() refuses a non-string name', () => {
    expect(() =>
      NamedArg.toBytesWithNamedArg(
        new NamedArg(['amount'] as any, CLValue.newCLUint8(1))
      )
    ).toThrow('Invalid arg name: expected a string, got object');
  });
});
