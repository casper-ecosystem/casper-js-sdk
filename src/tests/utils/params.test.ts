import { describe, it, expect } from 'vitest';
import {
  isCasper2OrLater,
  parseGasPrice,
  parsePaymentAmount,
  parseTransferId
} from '../../utils/params';

describe('parseTransferId', () => {
  it('returns undefined for an absent memo', () => {
    expect(parseTransferId(undefined)).to.equal(undefined);
  });
  it('treats an empty memo as absent', () => {
    expect(parseTransferId('')).to.equal(undefined);
  });
  it('keeps memo 0', () => {
    expect(parseTransferId('0')).to.equal('0');
  });
  it('normalises leading zeros', () => {
    expect(parseTransferId('007')).to.equal('7');
  });
  it('keeps a memo above 2^53 exact', () => {
    expect(parseTransferId('9007199254740993')).to.equal('9007199254740993');
  });
  it('accepts u64 max', () => {
    expect(parseTransferId('18446744073709551615')).to.equal(
      '18446744073709551615'
    );
  });
  it.each([
    '18446744073709551616',
    'abc',
    'MEMO123',
    '1e3',
    '0x10',
    ' 12 ',
    '-1',
    '1.0',
    ' '
  ])('rejects %j', memo => {
    expect(() => parseTransferId(memo)).to.throw(/memo/);
  });
});

describe('parsePaymentAmount', () => {
  it('parses a typical amount', () => {
    expect(parsePaymentAmount('2500000000')).to.equal(2500000000);
  });
  it('accepts zero', () => {
    expect(parsePaymentAmount('0')).to.equal(0);
  });
  it('accepts the max safe integer', () => {
    expect(parsePaymentAmount('9007199254740991')).to.equal(
      Number.MAX_SAFE_INTEGER
    );
  });
  it('rejects above the max safe integer', () => {
    expect(() => parsePaymentAmount('9007199254740992')).to.throw(
      /paymentAmount/
    );
  });
  it('rejects an empty amount', () => {
    expect(() => parsePaymentAmount('')).to.throw(/paymentAmount/);
  });
  it.each(['1e9', '0x10', ' 1', '-1', '1.5'])('rejects %j', amount => {
    expect(() => parsePaymentAmount(amount)).to.throw(/paymentAmount/);
  });
});

describe('isCasper2OrLater', () => {
  it.each(['2.0.0', '2', '3.1.0', '20.0.0'])('is true for %j', version => {
    expect(isCasper2OrLater(version)).to.equal(true);
  });
  it('is false for 1.5.6', () => {
    expect(isCasper2OrLater('1.5.6')).to.equal(false);
  });
  it('throws on an empty version', () => {
    expect(() => isCasper2OrLater('')).to.throw();
  });
  it.each(['v2.0.0', '2x', 'casper'])('throws on %j', version => {
    expect(() => isCasper2OrLater(version)).to.throw(version);
  });
});

describe('parseGasPrice', () => {
  it.each([1, 255])('accepts %s', v => {
    expect(parseGasPrice(v)).to.equal(v);
  });
  it.each([0, 256, 1.5, -1, NaN])('throws on %s', v => {
    expect(() => parseGasPrice(v)).to.throw(/gasPrice/);
  });
});
