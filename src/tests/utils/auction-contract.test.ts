import { describe, it, expect } from 'vitest';
import { resolveAuctionContractHash } from '../../utils/auction-contract';
import { AuctionManagerContractHashMap } from '../../utils/constants';
import { CasperNetworkName } from '../../@types';

const HASH = 'ab'.repeat(32);

describe('resolveAuctionContractHash', () => {
  it('returns an explicit hash for any chain', () => {
    expect(resolveAuctionContractHash('anything', HASH)).toBe(HASH);
  });

  it.each([
    CasperNetworkName.Mainnet,
    CasperNetworkName.Testnet,
    CasperNetworkName.Integration
  ])('returns the mapped hash for %s', chain => {
    expect(resolveAuctionContractHash(chain)).toBe(
      AuctionManagerContractHashMap[chain]
    );
  });

  it('throws for dev-net and names the chain and contractHash', () => {
    expect(() => resolveAuctionContractHash('dev-net')).toThrow(/dev-net/);
    expect(() => resolveAuctionContractHash('dev-net')).toThrow(/contractHash/);
  });

  it('accepts an explicit hash for dev-net', () => {
    expect(resolveAuctionContractHash('dev-net', HASH)).toBe(HASH);
  });

  it('throws for an unknown chain', () => {
    expect(() => resolveAuctionContractHash('casper-net-1')).toThrow(
      /casper-net-1/
    );
  });

  it.each(['toString', '__proto__', 'constructor'])(
    'throws for prototype key %s',
    key => {
      expect(() => resolveAuctionContractHash(key)).toThrow();
    }
  );

  it('treats an empty explicit hash as not given', () => {
    expect(resolveAuctionContractHash('casper', '')).toBe(
      AuctionManagerContractHashMap[CasperNetworkName.Mainnet]
    );
  });

  it('keeps all four keys with an empty DevNet value', () => {
    expect(Object.keys(AuctionManagerContractHashMap).sort()).toEqual(
      Object.values(CasperNetworkName).sort()
    );
    expect(AuctionManagerContractHashMap[CasperNetworkName.DevNet]).toBe('');
  });
});
