import { TypedJSON } from 'typedjson';
import { expect } from 'vitest';

import {
  Bid,
  Conversions,
  DelegationKind,
  Delegator,
  Reservation
} from '../../types';
import { auctionBidV1Json, auctionBidV2Json } from '../data';

describe('Bid', () => {
  it('should parse auction bid V1', () => {
    const serializer = new TypedJSON(Bid);
    const parsed = serializer.parse(auctionBidV1Json);

    expect(parsed).to.not.be.undefined;
    expect(parsed).to.not.be.null;

    expect(parsed!.stakedAmount.toString()).to.equal(
      auctionBidV1Json.staked_amount
    );
    expect(parsed!.delegationRate).to.equal(auctionBidV1Json.delegation_rate);
    expect(parsed!.inactive).to.equal(auctionBidV1Json.inactive);
    expect(parsed!.delegators[0].stakedAmount.toString()).to.equal(
      auctionBidV1Json.delegators[0].staked_amount
    );
    expect(parsed!.delegators[0].bondingPurse.toPrefixedString()).to.equal(
      auctionBidV1Json.delegators[0].bonding_purse
    );
    expect(parsed!.delegators[0].delegatorKind.toHex()).to.equal(
      auctionBidV1Json.delegators[0].public_key
    );
    expect(parsed!.delegators[0].validatorPublicKey.toHex()).to.equal(
      auctionBidV1Json.delegators[0].delegatee
    );
  });

  it('should parse auction bid V2', () => {
    const serializer = new TypedJSON(Bid);
    const parsed = serializer.parse(auctionBidV2Json);

    expect(parsed).to.not.be.undefined;
    expect(parsed).to.not.be.null;

    expect(parsed!.stakedAmount.toString()).to.equal(
      auctionBidV2Json.staked_amount
    );
    expect(parsed!.delegationRate).to.equal(auctionBidV2Json.delegation_rate);
    expect(parsed!.inactive).to.equal(auctionBidV2Json.inactive);
    expect(parsed!.delegators[0].stakedAmount.toString()).to.equal(
      auctionBidV2Json.delegators[0].delegator.staked_amount
    );
    expect(parsed!.delegators[0].bondingPurse.toPrefixedString()).to.equal(
      auctionBidV2Json.delegators[0].delegator.bonding_purse
    );
    expect(parsed!.delegators[0].delegatorKind.toHex()).to.equal(
      auctionBidV2Json.delegators[0].delegator.delegator_kind.PublicKey
    );
    expect(parsed!.delegators[0].validatorPublicKey.toHex()).to.equal(
      auctionBidV2Json.delegators[0].delegator.validator_public_key
    );
  });
});

describe('DelegationKind.fromJSON Purse', () => {
  const A = 'aa'.repeat(32);

  it('accepts a 32-byte purse with access 7', () => {
    const kind = DelegationKind.fromJSON({ Purse: A });
    expect(Conversions.encodeBase16(kind.purse!.data)).to.equal(A);
    expect(kind.purse!.access).to.equal(7);
  });

  it('rejects a 33-byte purse', () => {
    expect(() => DelegationKind.fromJSON({ Purse: A + '07' })).to.throw(
      'DelegationKind.fromJSON:'
    );
  });

  it('rejects a 31-byte purse', () => {
    expect(() => DelegationKind.fromJSON({ Purse: 'aa'.repeat(31) })).to.throw(
      'DelegationKind.fromJSON:'
    );
  });
});

describe('DelegationKind purse JSON round trip', () => {
  const A = 'aa'.repeat(32);
  const PK = '01' + 'ab'.repeat(32);

  it('writes Purse as bare hex', () => {
    const kind = DelegationKind.fromJSON({ Purse: A });
    expect(new TypedJSON(DelegationKind).toPlainJson(kind)).to.deep.equal({
      Purse: A
    });
  });

  it('writes PublicKey unchanged', () => {
    const kind = DelegationKind.fromJSON({ PublicKey: PK });
    expect(new TypedJSON(DelegationKind).toPlainJson(kind)).to.deep.equal({
      PublicKey: PK
    });
  });

  it('reads Purse through the decorator path', () => {
    const kind = new TypedJSON(DelegationKind).parse({ Purse: A });
    expect(Conversions.encodeBase16(kind!.purse!.data)).to.equal(A);
  });

  it('rejects a wrong purse length on the decorator path', () => {
    const t = new TypedJSON(DelegationKind, {
      errorHandler: e => {
        throw e;
      }
    });
    expect(() => t.parse({ Purse: 'aa'.repeat(31) })).to.throw(
      'Purse must be 32 bytes'
    );
    expect(() => DelegationKind.fromJSON({ Purse: 'aa'.repeat(31) })).to.throw(
      'Purse must be 32 bytes'
    );
  });

  it('rejects a purse that is not hex', () => {
    expect(() => DelegationKind.fromJSON({ Purse: 'zz'.repeat(32) })).to.throw(
      'Purse must be hex'
    );
    const t = new TypedJSON(DelegationKind, {
      errorHandler: e => {
        throw e;
      }
    });
    expect(() => t.parse({ Purse: 'g1'.repeat(32) })).to.throw(
      'Purse must be hex'
    );
  });

  it('reads the uref purse form earlier versions wrote', () => {
    const kind = new TypedJSON(DelegationKind).parse({
      Purse: `uref-${A}-007`
    });
    expect(Conversions.encodeBase16(kind!.purse!.data)).to.equal(A);
    expect(
      Conversions.encodeBase16(
        DelegationKind.fromJSON({ Purse: `uref-${A}-007` }).purse!.data
      )
    ).to.equal(A);
  });

  it('keeps toHex unchanged', () => {
    const kind = DelegationKind.fromJSON({ Purse: A });
    expect(kind.toHex()).to.equal(`uref-${A}-007`);
  });

  for (const [name, Cls, base] of [
    [
      'Delegator',
      Delegator,
      {
        bonding_purse: `uref-${'bb'.repeat(32)}-007`,
        staked_amount: '10',
        validator_public_key: PK
      }
    ],
    [
      'Reservation',
      Reservation,
      { delegation_rate: 5, validator_public_key: PK }
    ]
  ] as const) {
    it(`${name} reads the uref purse form earlier versions wrote`, () => {
      const parsed: any = new TypedJSON(Cls as any, {
        errorHandler: e => {
          throw e;
        }
      }).parse({ ...base, delegator_kind: { Purse: `uref-${A}-007` } });
      expect(
        Conversions.encodeBase16(parsed.delegatorKind.purse.data)
      ).to.equal(A);
    });

    it(`${name} round trip keeps purse bytes`, () => {
      const json = { ...base, delegator_kind: { Purse: A } };
      const t = new TypedJSON(Cls as any);
      const parsed: any = t.parse(json);
      const out: any = t.toPlainJson(parsed);
      expect(out.delegator_kind).to.deep.equal({ Purse: A });
      const again: any = t.parse(out);
      expect(Conversions.encodeBase16(again.delegatorKind.purse.data)).to.equal(
        A
      );
    });
  }
});
