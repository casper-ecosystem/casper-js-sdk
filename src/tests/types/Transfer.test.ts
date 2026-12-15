import { describe, it, expect } from 'vitest';
import { TypedJSON } from 'typedjson';

import {
  CLValueUInt512,
  Hash,
  InitiatorAddr,
  PublicKey,
  TransactionHash,
  Transfer
} from '../../types';
import { expectJsonRoundTrip } from '../roundtrip';

const deployHash =
  '683cbcf69dd1a029d4291e873d600566b50b40a7a40da2ba98e169971cd92ddd';
const fromAccountHash =
  'account-hash-d9c89d3ef62f1c8c5f951d1e44f136f133b728ae7291ea5d4f36530b6f02a910';
const toAccountHash =
  'account-hash-c54c0a2fd689a68dd4114d4852fefa414d24d04f531176729070ca83bd924bea';
const sourceUref =
  'uref-b27476d0aa1d55ce26512424b40b093e3057b4d79636f124a3a5e1a9f44733e8-007';
const targetUref =
  'uref-654802c4a00cf5e05ecb5c57a7d7731b1f8fa50036c17b49a4b0a5e71dd35055-004';

describe('Transfer', () => {
  describe('V1 wire format', () => {
    const transferV1Json = {
      amount: '193125900000000',
      deploy_hash: deployHash,
      from: fromAccountHash,
      gas: '0',
      id: 7,
      source: sourceUref,
      target: targetUref,
      to: toAccountHash
    };

    it('parses via Transfer.fromJSON and normalizes into the unified shape', () => {
      const transfer = Transfer.fromJSON(transferV1Json);

      expect(transfer.amount.toString()).to.equal(transferV1Json.amount);
      expect(transfer.gas).to.equal(0);
      expect(transfer.id).to.equal(transferV1Json.id);
      expect(transfer.source.toPrefixedString()).to.equal(
        transferV1Json.source
      );
      expect(transfer.target.toPrefixedString()).to.equal(
        transferV1Json.target
      );
      expect(transfer.to?.toPrefixedString()).to.equal(transferV1Json.to);
      expect(transfer.transactionHash.deploy?.toHex()).to.equal(deployHash);
      expect(transfer.from.accountHash?.toPrefixedString()).to.equal(
        fromAccountHash
      );
      expect(transfer.getTransferV1()).to.not.be.undefined;
      expect(transfer.getTransferV2()).to.be.undefined;
    });

    it("also parses the bare (unwrapped) V1 shape that predates the 'Version1' wrapper", () => {
      const transfer = Transfer.fromJSON(transferV1Json);
      expect(transfer.amount.toString()).to.equal(transferV1Json.amount);
    });
  });

  describe('id', () => {
    const LARGE = '1643249708140839113';
    const v2 = (id: unknown) => ({
      Version2: {
        amount: '1',
        transaction_hash: { Version1: deployHash },
        from: { AccountHash: fromAccountHash },
        gas: '0',
        id,
        source: sourceUref,
        target: targetUref,
        to: toAccountHash
      }
    });
    const bareV1 = (id: unknown) => ({
      amount: '1',
      deploy_hash: deployHash,
      from: fromAccountHash,
      gas: '0',
      id,
      source: sourceUref,
      target: targetUref,
      to: toAccountHash
    });
    const wrappedV1 = (id: unknown) => ({ Version1: bareV1(id) });
    const shapes = [
      ['Version2', v2],
      ['Version1', wrappedV1],
      ['bare V1', bareV1]
    ] as const;

    it.each(shapes)('%s: reads an id above 2^53', (_name, make) => {
      const transfer = Transfer.fromJSON(make(LARGE));

      expect(transfer.id).to.equal(Number(LARGE));
      expect(transfer.exactId).to.equal(LARGE);
    });

    it.each(shapes)('%s: gives a safe id in both members', (_name, make) => {
      const transfer = Transfer.fromJSON(make(42));

      expect(transfer.id).to.equal(42);
      expect(transfer.exactId).to.equal('42');
    });

    it.each(shapes)('%s: leaves both unset for a null id', (_name, make) => {
      const transfer = Transfer.fromJSON(make(null));

      expect(transfer.id ?? undefined).to.equal(undefined);
      expect(Object.keys(transfer)).to.not.include('exactId');
    });

    it.each(shapes)(
      '%s: leaves both unset when the id key is absent',
      (_name, make) => {
        const json = JSON.parse(JSON.stringify(make(1)), (key, value) =>
          key === 'id' ? undefined : value
        );
        expect(JSON.stringify(json)).to.not.include('"id"');

        const transfer = Transfer.fromJSON(json);

        expect(transfer.id ?? undefined).to.equal(undefined);
        expect(Object.keys(transfer)).to.not.include('exactId');
      }
    );

    it('does not claim an exact id for a number that was already rounded', () => {
      const transfer = Transfer.fromJSON(bareV1(Number(LARGE)));

      expect(transfer.id).to.equal(Number(LARGE));
      expect(Object.keys(transfer)).to.not.include('exactId');
    });

    it('carries the exact id on the original V1 transfer', () => {
      expect(
        Transfer.fromJSON(bareV1(LARGE)).getTransferV1()?.exactId
      ).to.equal(LARGE);
    });

    it.each(['abc', '-1', '1.5', '', 1.5, -1, true, {}])(
      'rejects the id %j',
      id => {
        expect(() => Transfer.fromJSON(bareV1(id))).to.throw(/TransferV1\.id/);
      }
    );

    it('writes the id as a number and no exactId', () => {
      const v1 = Transfer.fromJSON(bareV1(7)).getTransferV1()!;
      const written = new TypedJSON(v1.constructor as any).toPlainJson(
        v1
      ) as any;

      expect(written.id).to.equal(7);
      expect(written).to.not.have.property('exactId');
    });
  });

  describe('V2 wire format', () => {
    const transferV2Json = {
      Version2: {
        amount: '193125900000000',
        transaction_hash: { Version1: deployHash },
        from: { AccountHash: fromAccountHash },
        gas: '0',
        id: 3,
        source: sourceUref,
        target: targetUref,
        to: toAccountHash
      }
    };

    it('parses via Transfer.fromJSON and preserves the V2 fields', () => {
      const transfer = Transfer.fromJSON(transferV2Json);

      expect(transfer.amount.toString()).to.equal(
        transferV2Json.Version2.amount
      );
      expect(transfer.gas).to.equal(0);
      expect(transfer.id).to.equal(transferV2Json.Version2.id);
      expect(transfer.source.toPrefixedString()).to.equal(sourceUref);
      expect(transfer.target.toPrefixedString()).to.equal(targetUref);
      expect(transfer.to?.toPrefixedString()).to.equal(toAccountHash);
      expect(transfer.transactionHash.transactionV1?.toHex()).to.equal(
        deployHash
      );
      expect(transfer.from.accountHash?.toPrefixedString()).to.equal(
        fromAccountHash
      );
      expect(transfer.getTransferV2()).to.not.be.undefined;
      expect(transfer.getTransferV1()).to.be.undefined;
    });

    it('round-trips through its own (unified) JSON shape: toJSON(fromJSON(x)) deep-equals', () => {
      const serializer = new TypedJSON(Transfer);
      const transfer = Transfer.fromJSON(transferV2Json);

      const json = JSON.parse(serializer.stringify(transfer));
      expectJsonRoundTrip(serializer, json);

      expect(json.amount).to.equal(transferV2Json.Version2.amount);
      expect(json.transaction_hash).to.deep.equal(
        transferV2Json.Version2.transaction_hash
      );
    });
  });

  describe('Transfer.toJSON', () => {
    const v1Flat = {
      amount: '193125900000000',
      deploy_hash: deployHash,
      from: fromAccountHash,
      gas: '0',
      id: 7,
      source: sourceUref,
      target: targetUref,
      to: toAccountHash
    };
    const v2Versioned = {
      Version2: {
        amount: '193125900000000',
        transaction_hash: { Version1: deployHash },
        from: { AccountHash: fromAccountHash },
        gas: '0',
        id: 3,
        source: sourceUref,
        target: targetUref,
        to: toAccountHash
      }
    };

    it('writes {Version2} deep-equal to the input', () => {
      expect(Transfer.toJSON(Transfer.fromJSON(v2Versioned))).to.deep.equal(
        v2Versioned
      );
    });

    it('writes {Version1} deep-equal to the input', () => {
      const input = { Version1: v1Flat };
      expect(Transfer.toJSON(Transfer.fromJSON(input))).to.deep.equal(input);
    });

    it('wraps a flat V1 input and reads back equal', () => {
      const original = Transfer.fromJSON(v1Flat);
      const json = Transfer.toJSON(original);
      expect(json).to.deep.equal({ Version1: v1Flat });
      expect(Transfer.toJSON(Transfer.fromJSON(json))).to.deep.equal(json);
      expect(Transfer.fromJSON(json).amount.toString()).to.equal(
        original.amount.toString()
      );
    });

    it('writes a Transfer built in code as {Version2} that reads back', () => {
      const source = Transfer.fromJSON(v2Versioned);
      const built = new Transfer();
      built.amount = source.amount;
      built.transactionHash = source.transactionHash;
      built.from = source.from;
      built.gas = source.gas;
      built.id = source.id;
      built.source = source.source;
      built.target = source.target;
      built.to = source.to;

      const json = Transfer.toJSON(built);
      expect(json).to.deep.equal(v2Versioned);
      const back = Transfer.fromJSON(json);
      expect(back.amount.toString()).to.equal(built.amount.toString());
      expect(back.gas).to.equal(built.gas);
      expect(back.id).to.equal(built.id);
      expect(back.source.toPrefixedString()).to.equal(sourceUref);
      expect(back.to?.toPrefixedString()).to.equal(toAccountHash);
    });

    it('leaves JSON.stringify(transfer) unchanged', () => {
      const transfer = Transfer.fromJSON(v2Versioned);
      expect(Object.prototype.hasOwnProperty.call(Transfer.prototype, 'toJSON'))
        .to.be.false;
      expect(JSON.parse(JSON.stringify(transfer)).Version2).to.be.undefined;
    });

    it('writes fields edited after parsing', () => {
      const v2 = Transfer.fromJSON(v2Versioned);
      v2.amount = CLValueUInt512.fromJSON('999');
      v2.id = 42;
      const v2Out = Transfer.toJSON(v2);
      expect(v2Out.Version2.amount).to.equal('999');
      expect(v2Out.Version2.id).to.equal(42);

      const v1 = Transfer.fromJSON({ Version1: v1Flat });
      v1.amount = CLValueUInt512.fromJSON('999');
      v1.to = undefined;
      const v1Out = Transfer.toJSON(v1);
      expect(v1Out.Version1.amount).to.equal('999');
      expect(v1Out.Version1.to).to.equal(null);
      expect(v1Out.Version1.deploy_hash).to.equal(deployHash);
    });

    it('writes the edited sender and hash of a Version1 transfer', () => {
      const key = PublicKey.fromHex(
        '01197f6b23e16c8532c6abc838facd5ea789be0c76b2920334039bfa8b3d368d61'
      );
      const v1 = Transfer.fromJSON({ Version1: v1Flat });
      v1.from = new InitiatorAddr(key);
      v1.transactionHash = TransactionHash.fromDeployHash(
        Hash.fromHex('cd'.repeat(32))
      );
      const out = Transfer.toJSON(v1);
      expect(out.Version1.from).to.equal(key.accountHash().toPrefixedString());
      expect(out.Version1.deploy_hash).to.equal('cd'.repeat(32));
    });

    it('throws on a Version1 transfer given a hash that is not a deploy hash', () => {
      const v1 = Transfer.fromJSON({ Version1: v1Flat });
      v1.transactionHash = TransactionHash.fromTransactionHash(
        Hash.fromHex('cd'.repeat(32))
      );
      expect(() => Transfer.toJSON(v1)).to.throw('deploy hash');
    });

    it('keeps null to and id from node JSON', () => {
      const v1Null = { ...v1Flat, to: null, id: null };
      const v2Null = {
        Version2: { ...v2Versioned.Version2, to: null, id: null }
      };
      for (const input of [{ Version1: v1Null }, v2Null]) {
        const parsed = Transfer.fromJSON(input);
        expect(parsed.to).to.be.undefined;
        expect(parsed.id).to.be.undefined;
        expect(Transfer.toJSON(parsed)).to.deep.equal(input);
      }
      expect(Transfer.toJSON(Transfer.fromJSON(v1Null))).to.deep.equal({
        Version1: v1Null
      });
    });

    it('writes a large id as the number it was read as', () => {
      const transfer = Transfer.fromJSON({
        Version2: {
          amount: '1',
          transaction_hash: { Version1: deployHash },
          from: { AccountHash: fromAccountHash },
          gas: '0',
          id: '1643249708140839113',
          source: sourceUref,
          target: targetUref,
          to: toAccountHash
        }
      });

      expect(Transfer.toJSON(transfer).Version2.id).to.equal(
        Number('1643249708140839113')
      );
    });

    it('throws on a transfer missing required fields', () => {
      expect(() => Transfer.toJSON(new Transfer())).to.throw();
    });
  });
});
