import { describe, it, expect, vi } from 'vitest';

import { deserializeArgs } from '../../types';
import { isLenientRead, readLeniently } from '../../types/lenientRead';

const U8_ARG = ['a', { cl_type: 'U8', bytes: '01' }];

describe('readLeniently', () => {
  it('is off outside a scope', () => {
    expect(isLenientRead()).to.equal(false);
  });

  it('leaves deserializeArgs strict outside a scope', () => {
    expect(() => deserializeArgs('x')).to.throw(
      'Invalid argument format for deserialization.'
    );
  });

  it('reads malformed args as undefined inside a scope', () => {
    expect(readLeniently(() => deserializeArgs('x'))).to.equal(undefined);
  });

  it('reads an undecodable arg as undefined without logging', () => {
    const logged = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const args = readLeniently(() =>
      deserializeArgs([['a', { cl_type: 'NoSuchType', bytes: '00' }]])
    );

    expect(args).to.equal(undefined);
    expect(logged.mock.calls).to.have.lengthOf(0);
    logged.mockRestore();
  });

  it.each([
    ['a list', [U8_ARG]],
    ['a Named wrapper', { Named: [U8_ARG] }]
  ])('still decodes %s inside a scope', (_name, json) => {
    const args = readLeniently(() => deserializeArgs(json));

    expect([...args!.args.keys()]).to.deep.equal(['a']);
  });

  it('ends the scope when the callback throws', () => {
    expect(() =>
      readLeniently(() => {
        throw new Error('x');
      })
    ).to.throw('x');
    expect(isLenientRead()).to.equal(false);
  });

  it('keeps the outer scope open after an inner one returns', () => {
    const seen = readLeniently(() => [
      readLeniently(isLenientRead),
      isLenientRead()
    ]);

    expect(seen).to.deep.equal([true, true]);
    expect(isLenientRead()).to.equal(false);
  });
});
