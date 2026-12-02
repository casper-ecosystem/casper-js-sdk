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

  it.each([
    [
      CasperNetworkName.Mainnet,
      'ccb576d6ce6dec84a551e48f0d0b7af89ddba44c7390b690036257a04a3ae9ea'
    ],
    [
      CasperNetworkName.Testnet,
      '93d923e336b20a4c4ca14d592b60e5bd3fe330775618290104f9beb326db7ae2'
    ],
    [
      CasperNetworkName.Integration,
      'e22d38bcf3454a93face78a353feaccbf1d637d1ef9ef2e061a655728ff59bbe'
    ]
  ])('resolves %s to its published auction hash', (chain, hash) => {
    expect(resolveAuctionContractHash(chain)).toBe(hash);
  });

  it('keeps all four keys with an empty DevNet value', () => {
    expect(Object.keys(AuctionManagerContractHashMap).sort()).toEqual(
      Object.values(CasperNetworkName).sort()
    );
    expect(AuctionManagerContractHashMap[CasperNetworkName.DevNet]).toBe('');
  });
});
