import { TypedJSON, jsonMember, jsonObject } from 'typedjson';
import { assert, expect } from 'vitest';

import {
  AccountHash,
  InitiatorAddr,
  PublicKey,
  TransactionV1
} from '../../types';
import txWithKeys from '../data/transaction/transaction_with_keys.json';

@jsonObject
class UnderTest {
  @jsonMember({
    deserializer: json => InitiatorAddr.fromJSON(json),
    serializer: value => value.toJSON()
  })
  public a: InitiatorAddr;
}

describe('InitiatorAddr', () => {
  const serializer = new TypedJSON(UnderTest);
  it('should parse InitiatorAddr::PublicKey correctly', () => {
    const mockJson = {
      a: {
        PublicKey:
          '01f0b77e728673aef7f984fd41d38a9424fd1796e07968534625c5b24b997ab34b'
      }
    };
    const parsed = serializer.parse(mockJson);
    if (parsed) {
      const reserialized = JSON.parse(serializer.stringify(parsed));
      expect(reserialized).to.deep.eq(mockJson);
    } else {
      assert.fail('InitiatorAddr is undefined');
    }
  });
  it('should parse InitiatorAddr::AccountHash correctly', () => {
    const mockJson = {
      a: {
        AccountHash:
          'account-hash-032816afac5b702a899ff861f4192b2bea3cd4f109a8b90140a318054b97c139'
      }
    };
    const parsed = serializer.parse(mockJson);
    if (parsed) {
      const reserialized = JSON.parse(serializer.stringify(parsed));
      expect(reserialized).to.deep.eq(mockJson);
    } else {
      assert.fail('InitiatorAddr is undefined');
    }
  });
  describe('single-variant JSON', () => {
    const pkHex = (txWithKeys as any).transaction.Version1.payload
      .initiator_addr.PublicKey;
    const ah = `account-hash-${'ab'.repeat(32)}`;

    it('parses PublicKey', () => {
      const a = InitiatorAddr.fromJSON({ PublicKey: pkHex });
      expect(a.publicKey?.toHex()).toBe(pkHex);
      expect(a.accountHash).toBeUndefined();
    });

    it('parses AccountHash', () => {
      const a = InitiatorAddr.fromJSON({ AccountHash: ah });
      expect(a.accountHash?.toPrefixedString()).toBe(ah);
      expect(a.publicKey).toBeUndefined();
    });

    it('rejects an empty object', () => {
      expect(() => InitiatorAddr.fromJSON({})).toThrow(/exactly one variant/);
    });

    it('rejects both variants', () => {
      expect(() =>
        InitiatorAddr.fromJSON({ PublicKey: pkHex, AccountHash: ah })
      ).toThrow(/exactly one variant/);
    });

    it.each([['publicKey'], ['accountHash']])(
      'rejects lowercase key %s',
      key => {
        const value = key === 'publicKey' ? pkHex : ah;
        expect(() => InitiatorAddr.fromJSON({ [key]: value })).toThrow(
          /exactly one variant/
        );
      }
    );

    it('is rejected through TransactionV1.fromJSON when empty', () => {
      const j = structuredClone(txWithKeys) as any;
      j.transaction.Version1.payload.initiator_addr = {};
      expect(() => TransactionV1.fromJSON(j)).toThrow(/exactly one variant/);
    });

    it('toBytes throws when both are set in code', () => {
      const a = new InitiatorAddr(
        PublicKey.fromHex(pkHex),
        AccountHash.fromString(ah)
      );
      expect(() => a.toBytes()).toThrow(/exactly one variant/);
    });
  });
});
