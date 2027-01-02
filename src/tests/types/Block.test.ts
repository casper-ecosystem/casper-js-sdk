import { describe, it, expect } from 'vitest';
import { TypedJSON } from 'typedjson';

import {
  Block,
  BlockBodyV2,
  BlockTransaction,
  BlockWrapper,
  BlockV1,
  BlockV2,
  Hash,
  Proof,
  TransactionCategory,
  TransactionVersion,
  parseBlockTransactions
} from '../../types';
import { getBlockByHashJson } from '../data';
import getBlockByHashV1Json from '../data/rpc_response/get_block_by_hash_v1.json';
import { expectTimestampRejected, ZLESS_TIMESTAMP } from '../timestamp';

// era_end: null round-trips as an absent key (typedjson drops undefined optional
// members on stringify rather than re-emitting null); strip it before comparing.
const omitNullEraEnd = <T extends { era_end: unknown }>(
  header: T
): Omit<T, 'era_end'> => {
  const rest = { ...header };
  delete (rest as { era_end?: unknown }).era_end;
  return rest;
};

describe('Block', () => {
  describe('V2', () => {
    const { block, proofs } = getBlockByHashJson.result.block_with_signatures;

    it('rejects a Z-less header timestamp', () => {
      expectTimestampRejected(() =>
        new TypedJSON(BlockV2).parse({
          ...block.Version2,
          header: { ...block.Version2.header, timestamp: ZLESS_TIMESTAMP }
        })
      );
    });

    it('round-trips BlockV2 through JSON: toJSON(fromJSON(x)) deep-equals the fixture', () => {
      const serializer = new TypedJSON(BlockV2);
      const parsed = serializer.parse(block.Version2);
      const reserialized = JSON.parse(serializer.stringify(parsed!));

      expect(reserialized).to.deep.equal({
        ...block.Version2,
        header: omitNullEraEnd(block.Version2.header)
      });
    });

    it('round-trips the null last_switch_block_hash of a genesis block', () => {
      const serializer = new TypedJSON(BlockWrapper);
      const header = { ...block.Version2.header, last_switch_block_hash: null };
      const wrapper = serializer.parse({
        Version2: { ...block.Version2, header }
      })!;

      expect(
        Block.newBlockFromBlockWrapper(wrapper, []).lastSwitchBlockHash
      ).toBeNull();
      expect(
        JSON.parse(serializer.stringify(wrapper)).Version2.header
      ).toHaveProperty('last_switch_block_hash', null);
    });

    it('newBlockFromBlockWrapper builds a Block exposing the origin BlockV2', () => {
      const wrapper = new TypedJSON(BlockWrapper).parse(block)!;
      const parsedProofs = TypedJSON.parseAsArray(proofs, Proof);
      const built = Block.newBlockFromBlockWrapper(wrapper, parsedProofs);

      expect(built.hash.toHex()).to.equal(block.Version2.hash);
      expect(built.height).to.equal(block.Version2.header.height);
      expect(built.eraID).to.equal(block.Version2.header.era_id);
      expect(built.proposer.toJSON()).to.equal(block.Version2.header.proposer);
      expect(built.currentGasPrice).to.equal(
        block.Version2.header.current_gas_price
      );
      expect(built.lastSwitchBlockHash?.toHex()).to.equal(
        block.Version2.header.last_switch_block_hash
      );
      expect(built.eraEnd).to.be.undefined;
      expect(built.getBlockV2()).to.not.be.undefined;
      expect(built.getBlockV1()).to.be.undefined;
      expect(built.transactions).to.have.lengthOf(1);
      expect(built.transactions[0].hash.toHex()).to.equal(
        block.Version2.body.transactions['3'][0].Deploy
      );
      expect(built.proofs).to.deep.equal(parsedProofs);
    });
  });

  describe('V1', () => {
    const { block, proofs } = getBlockByHashV1Json.result.block_with_signatures;

    it('rejects a Z-less header timestamp', () => {
      expectTimestampRejected(() =>
        new TypedJSON(BlockV1).parse({
          ...block.Version1,
          header: { ...block.Version1.header, timestamp: ZLESS_TIMESTAMP }
        })
      );
    });

    it('round-trips BlockV1 through JSON: toJSON(fromJSON(x)) deep-equals the fixture', () => {
      const serializer = new TypedJSON(BlockV1);
      const parsed = serializer.parse(block.Version1);
      const reserialized = JSON.parse(serializer.stringify(parsed!));

      expect(reserialized).to.deep.equal({
        ...block.Version1,
        header: omitNullEraEnd(block.Version1.header)
      });
    });

    it('newBlockFromBlockWrapper builds a Block exposing the origin BlockV1', () => {
      const wrapper = new TypedJSON(BlockWrapper).parse(block)!;
      const parsedProofs = TypedJSON.parseAsArray(proofs, Proof);
      const built = Block.newBlockFromBlockWrapper(wrapper, parsedProofs);

      expect(built.hash.toHex()).to.equal(block.Version1.hash);
      expect(built.height).to.equal(block.Version1.header.height);
      expect(built.eraID).to.equal(block.Version1.header.era_id);
      expect(built.proposer.toJSON()).to.equal(block.Version1.body.proposer);
      expect(built.currentGasPrice).to.equal(1); // V1 blocks are always gas price 1
      expect(built.lastSwitchBlockHash).to.be.null;
      expect(built.getBlockV1()).to.not.be.undefined;
      expect(built.getBlockV2()).to.be.undefined;
      expect(built.transactions).to.have.lengthOf(
        block.Version1.body.deploy_hashes.length +
          block.Version1.body.transfer_hashes.length
      );
      expect(built.proofs).to.deep.equal(parsedProofs);
    });

    it('newBlockFromBlockV1 produces the same Block as going through the wrapper', () => {
      const blockV1 = new TypedJSON(BlockV1).parse(block.Version1)!;
      const built = Block.newBlockFromBlockV1(blockV1);

      expect(built.hash.toHex()).to.equal(block.Version1.hash);
      expect(built.proofs).to.deep.equal(blockV1.proofs);
    });
  });

  describe('block transactions', () => {
    const h1 = '11'.repeat(32);
    const h2 = '22'.repeat(32);
    const h3 = '33'.repeat(32);
    const bodyJson = (transactions: unknown) => ({
      transactions,
      rewarded_signatures: []
    });
    const parse = (transactions: unknown) =>
      new TypedJSON(BlockBodyV2).parse(bodyJson(transactions));

    it('serializes every transaction of a lane', () => {
      const transactions = {
        '5': [{ Version1: h1 }, { Version1: h2 }],
        '3': [{ Deploy: h3 }]
      };
      const body = parse(transactions)!;
      const out = new TypedJSON(BlockBodyV2).toPlainJson(body) as any;
      expect(out.transactions).to.deep.equal({
        '3': [{ Deploy: h3 }],
        '5': [{ Version1: h1 }, { Version1: h2 }]
      });
    });

    it('round-trips in ascending lane order', () => {
      const body = parse({
        '5': [{ Version1: h1 }, { Version1: h2 }],
        '3': [{ Deploy: h3 }]
      })!;
      const again = new TypedJSON(BlockBodyV2).parse(
        new TypedJSON(BlockBodyV2).toPlainJson(body) as object
      )!;
      expect(again.transactions.map(t => t.category)).to.deep.equal([3, 5, 5]);
      expect(again.transactions.map(t => t.version)).to.deep.equal([
        TransactionVersion.Deploy,
        TransactionVersion.V1,
        TransactionVersion.V1
      ]);
      expect(again.transactions.map(t => t.hash.toHex())).to.deep.equal([
        h3,
        h1,
        h2
      ]);
    });

    it('writes Version1 for V1 transactions', () => {
      const tx = new BlockTransaction(
        TransactionCategory.Small,
        TransactionVersion.V1,
        Hash.fromHex(h1)
      );
      expect(tx.toJSON()).to.equal(`{"5":[{"Version1":"${h1}"}]}`);
    });

    it('writes Deploy for deploy transactions', () => {
      const tx = new BlockTransaction(
        TransactionCategory.Large,
        TransactionVersion.Deploy,
        Hash.fromHex(h3)
      );
      expect(tx.toJSON()).to.equal(`{"3":[{"Deploy":"${h3}"}]}`);
    });

    it('reads lanes above 5', () => {
      const body = parse({ '6': [{ Version1: h1 }] })!;
      expect(body.transactions).to.have.length(1);
      expect(body.transactions[0].category).to.equal(6);
    });

    it('reads lanes above 5 in parseBlockTransactions', () => {
      const txs = parseBlockTransactions(`{"7":[{"Deploy":"${h3}"}]}`);
      expect(txs).to.have.length(1);
      expect(txs[0].category).to.equal(7);
      expect(txs[0].version).to.equal(TransactionVersion.Deploy);
      expect(txs[0].hash.toHex()).to.equal(h3);
    });

    it('rejects a zero-padded lane', () => {
      expect(() =>
        BlockTransaction.fromJSON({ '05': [{ Version1: h1 }] })
      ).to.throw('Invalid transaction lane');
      expect(() =>
        BlockTransaction.fromJSON({ '0': [{ Version1: h1 }], '00': [] })
      ).to.throw('Invalid transaction lane');
      expect(() =>
        parseBlockTransactions(`{"05":[{"Deploy":"${h3}"}]}`)
      ).to.throw('Invalid transaction lane');
    });

    it('rejects a non-numeric lane', () => {
      expect(() =>
        BlockTransaction.fromJSON({ x: [{ Version1: h1 }] })
      ).to.throw('Invalid transaction lane');
    });

    it('rejects a lane outside u8 range', () => {
      expect(() =>
        BlockTransaction.fromJSON({ '256': [{ Version1: h1 }] })
      ).to.throw('Invalid transaction lane');
      expect(() => parseBlockTransactions('{"256":[]}')).to.throw(
        'Invalid transaction lane'
      );
    });

    it('returns nothing for empty lanes', () => {
      expect(BlockTransaction.fromJSON({ '0': [], '1': [] })).to.deep.equal([]);
    });

    it('rejects a lane whose value is not an array', () => {
      expect(() => BlockTransaction.fromJSON({ '6': {} })).to.throw(
        'Invalid transaction lane'
      );
      expect(() => BlockTransaction.fromJSON({ '6': null })).to.throw(
        'Invalid transaction lane'
      );
    });

    it('rejects missing transactions instead of reading no transactions', () => {
      expect(() => BlockTransaction.fromJSON(undefined)).to.throw(
        'Invalid transactions'
      );
      expect(() => BlockTransaction.fromJSON(null)).to.throw(
        'Invalid transactions'
      );
      expect(() => BlockTransaction.fromJSON([])).to.throw(
        'Invalid transactions'
      );
      expect(() => parseBlockTransactions('null')).to.throw(
        'Invalid transactions'
      );
    });
  });
});
