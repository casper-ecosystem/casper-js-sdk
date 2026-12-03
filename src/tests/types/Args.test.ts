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

  it.each(['\uD800a', '\uDBFF\uD800', '\uD800\uD800\uDC00'])(
    'rejects %j, a high surrogate not followed by a low one',
    name => {
      expect(() => deserializeArgs([[name, u8(1)]])).toThrow(
        'Invalid arg name: not well-formed UTF-16'
      );
    }
  );

  it('rejects two mid-string lone surrogates that would encode to the same bytes', () => {
    expect(() =>
      deserializeArgs([
        ['\uD800a', u8(1)],
        ['\uDBFFa', u8(2)]
      ])
    ).toThrow('Invalid arg name: not well-formed UTF-16');
  });

  it.each(['a\uDC00', '\uDC00a', 'a\uDFFF'])(
    'rejects %j, a lone low surrogate',
    name => {
      expect(() => deserializeArgs([[name, u8(1)]])).toThrow(
        'Invalid arg name: not well-formed UTF-16'
      );
    }
  );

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

  it('Args.toBytes() refuses a lone-surrogate name built in code', () => {
    const args = Args.fromMap({ 'a\uD800': CLValue.newCLUint8(1) });
    expect(() => args.toBytes()).toThrow(
      'Invalid arg name: not well-formed UTF-16'
    );
  });

  it('NamedArg.toBytesWithNamedArg() refuses a lone-surrogate name', () => {
    expect(() =>
      NamedArg.toBytesWithNamedArg(
        new NamedArg('a\uD800', CLValue.newCLUint8(1))
      )
    ).toThrow('Invalid arg name: not well-formed UTF-16');
  });

  it('NamedArg.toBytesWithNamedArg() refuses a non-string name', () => {
    expect(() =>
      NamedArg.toBytesWithNamedArg(
        new NamedArg(['amount'] as any, CLValue.newCLUint8(1))
      )
    ).toThrow('Invalid arg name: expected a string, got object');
  });
});

describe('fromBytes strictness', () => {
  const u32 = (n: number) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, true);
    return b;
  };
  const cat = (...parts: Uint8Array[]) =>
    Uint8Array.from(parts.flatMap(p => Array.from(p)));

  it('rejects duplicate names', () => {
    const one = new NamedArg('amount', CLValue.newCLUInt512(1)).toBytes();
    const two = new NamedArg('amount', CLValue.newCLUInt512(2)).toBytes();
    expect(() => Args.fromBytes(cat(u32(2), one, two))).toThrow(
      'Duplicate arg name: "amount"'
    );
  });

  it('rejects trailing bytes', () => {
    const bytes = Args.fromMap({ a: CLValue.newCLUint8(1) }).toBytes();
    expect(() => Args.fromBytes(cat(bytes, Uint8Array.of(0)))).toThrow(
      'Args.fromBytes: 1 trailing byte(s)'
    );
  });

  it('rejects a name length past the end of input', () => {
    expect(() =>
      NamedArg.fromBytes(cat(u32(100), Uint8Array.of(97, 98)))
    ).toThrow('NamedArg.fromBytes: name length 100 exceeds input');
  });

  it('rejects a name that is not valid UTF-8', () => {
    const value = CLValueParser.toBytesWithType(CLValue.newCLUint8(1));
    expect(() =>
      NamedArg.fromBytes(cat(u32(1), Uint8Array.of(0xff), value))
    ).toThrow('Invalid arg name: not valid UTF-8');
  });

  it('keeps a leading BOM in the name', () => {
    const bytes = new NamedArg('\uFEFFamount', CLValue.newCLUint8(1)).toBytes();
    expect(NamedArg.fromBytes(bytes).name).toBe('\uFEFFamount');
  });

  it('Args.fromBytes() result does not share memory with its input', () => {
    const bytes = Args.fromMap({
      b: CLValue.newCLByteArray(Uint8Array.of(1, 2, 3, 4))
    }).toBytes();
    const args = Args.fromBytes(bytes);
    bytes.fill(0xff);
    expect(args.getByName('b')!.toString()).toBe('01020304');
  });

  it('NamedArg.fromBytes() result does not share memory with its input', () => {
    const bytes = new NamedArg(
      'b',
      CLValue.newCLByteArray(Uint8Array.of(1, 2, 3, 4))
    ).toBytes();
    const arg = NamedArg.fromBytes(bytes);
    bytes.fill(0xff);
    expect(arg.value.toString()).toBe('01020304');
  });

  it('Args.fromBytes() result does not share memory with a Buffer input', () => {
    const input = Buffer.from(
      Args.fromMap({
        b: CLValue.newCLByteArray(Uint8Array.of(1, 2, 3, 4))
      }).toBytes()
    );
    const args = Args.fromBytes(input);
    input.fill(0xff);
    expect(args.getByName('b')!.toString()).toBe('01020304');
  });

  it('NamedArg.fromBytes() result does not share memory with a Buffer input', () => {
    const input = Buffer.from(
      new NamedArg('b', CLValue.newCLByteArray(Uint8Array.of(1, 2, 3, 4))).toBytes()
    );
    const arg = NamedArg.fromBytes(input);
    input.fill(0xff);
    expect(arg.value.toString()).toBe('01020304');
  });

  it('rejects a count larger than the content', () => {
    const one = new NamedArg('a', CLValue.newCLUint8(1)).toBytes();
    expect(() => Args.fromBytes(cat(u32(2), one))).toThrow();
  });
});

describe('fromNamedArgs', () => {
  it('keeps a "__proto__" name as an entry', () => {
    const args = Args.fromNamedArgs([
      new NamedArg('__proto__', CLValue.newCLUint8(1))
    ]);
    expect(args.args.size).toBe(1);
    expect(args.getByName('__proto__')).toBeDefined();
  });

  it('keeps insertion order for integer-like names', () => {
    const v = CLValue.newCLUint8(1);
    const args = Args.fromNamedArgs([
      new NamedArg('b', v),
      new NamedArg('1', v),
      new NamedArg('a', v)
    ]);
    expect(Array.from(args.args.keys())).toEqual(['b', '1', 'a']);
  });

  it('keeps the last value for a duplicate name', () => {
    const args = Args.fromNamedArgs([
      new NamedArg('a', CLValue.newCLUint8(1)),
      new NamedArg('a', CLValue.newCLUint8(2))
    ]);
    expect(args.args.size).toBe(1);
    expect(args.getByName('a')).toEqual(CLValue.newCLUint8(2));
  });
});
