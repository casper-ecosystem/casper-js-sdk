import { expect } from 'vitest';

import { EventParser, EventName, RawEvent } from '../../sse';
import {
  apiVersionJson,
  blockAddedJson,
  transactionAcceptedJson,
  transactionProcessedJson,
  transactionExpiredJson,
  finalitySignatureJson,
  faultJson,
  stepJson
} from '../data/sse';
import { expectTimestampRejected, ZLESS_TIMESTAMP } from '../timestamp';

// Stringified, like the SSE `data:` line `SseClient` hands to `RawEvent`.
const raw = (eventType: string, payload: unknown): RawEvent =>
  new RawEvent(eventType, JSON.stringify(payload), '1');

describe('EventParser', () => {
  const parser = new EventParser();

  it('detects the top-level property matching the event name', () => {
    const data = JSON.stringify(blockAddedJson);

    expect(parser.shouldHandleEvent(data, EventName.BlockAddedEventType)).to.be
      .true;
    expect(parser.shouldHandleEvent(data, EventName.FaultEventType)).to.be
      .false;
  });

  it('returns false rather than throwing on unparsable JSON', () => {
    expect(parser.shouldHandleEvent('not json', EventName.BlockAddedEventType))
      .to.be.false;
  });

  it('wraps the raw payload and metadata verbatim, without parsing it', () => {
    const event = parser.parseEvent(
      '{"ApiVersion":"2.0.0"}',
      'ApiVersion',
      '7'
    );

    expect(event.data).to.equal('{"ApiVersion":"2.0.0"}');
    expect(event.eventType).to.equal('ApiVersion');
    expect(event.lastEventId).to.equal('7');
  });
});

describe('RawEvent — typed event parsing', () => {
  it('parses ApiVersion', () => {
    const event = raw(
      EventName.APIVersionEventType,
      apiVersionJson
    ).parseAsAPIVersionEvent();

    expect(event.apiVersion).to.equal('2.0.0');
  });

  it('parses BlockAdded (v2 block)', () => {
    const event = raw(
      EventName.BlockAddedEventType,
      blockAddedJson
    ).parseAsBlockAddedEvent();

    expect(event.BlockAdded.blockHash).to.equal(
      blockAddedJson.BlockAdded.block_hash
    );
    expect(event.BlockAdded.block.hash.toHex()).to.equal(
      blockAddedJson.BlockAdded.block_hash
    );
    expect(event.BlockAdded.block.height).to.equal(3444515);
  });

  it('parses TransactionAccepted (TransactionV1)', () => {
    const event = raw(
      EventName.TransactionAcceptedEventType,
      transactionAcceptedJson
    ).parseAsTransactionAcceptedEvent();

    expect(event).to.not.be.instanceOf(Error);
    expect(
      event.transactionAcceptedPayload.transaction.hash.transactionV1?.toHex()
    ).to.equal(transactionAcceptedJson.TransactionAccepted.Version1.hash);
  });

  it('parses TransactionProcessed', () => {
    const event = raw(
      EventName.TransactionProcessedEventType,
      transactionProcessedJson
    ).parseAsTransactionProcessedEvent();

    expect(event).to.not.be.instanceOf(Error);
    const payload = event.transactionProcessedPayload;
    expect(payload.transactionHash.transactionV1?.toHex()).to.equal(
      transactionProcessedJson.TransactionProcessed.transaction_hash.Version1
    );
    expect(payload.blockHash.toHex()).to.equal(
      transactionProcessedJson.TransactionProcessed.block_hash
    );
    expect(payload.executionResult.cost).to.equal(100000000);
    expect(payload.messages).to.deep.equal([]);
  });

  it('TransactionProcessed: a transfer id above 2^53 is never yielded rounded', () => {
    const unsafeId = '9007199254740993';
    const json = structuredClone(transactionProcessedJson) as any;
    json.TransactionProcessed.execution_result = {
      Version2: {
        initiator: json.TransactionProcessed.initiator_addr,
        error_message: null,
        limit: '100',
        consumed: '100',
        cost: '100',
        payment: [],
        transfers: [
          {
            Version2: {
              amount: '1',
              transaction_hash: json.TransactionProcessed.transaction_hash,
              from: json.TransactionProcessed.initiator_addr,
              gas: '0',
              id: '__ID__',
              source:
                'uref-0000000000000000000000000000000000000000000000000000000000000001-007',
              target:
                'uref-0000000000000000000000000000000000000000000000000000000000000002-007',
              to: null
            }
          }
        ],
        size_estimate: 1,
        effects: []
      }
    };
    const text = JSON.stringify(json).replace('"__ID__"', unsafeId);
    expect(text).to.contain(`"id":${unsafeId}`);

    let transfers: any[];
    try {
      transfers = new RawEvent(
        EventName.TransactionProcessedEventType,
        text,
        '1'
      ).parseAsTransactionProcessedEvent().transactionProcessedPayload
        .executionResult.transfers;
    } catch {
      return;
    }
    for (const t of transfers ?? []) {
      expect(typeof t.id === 'number' && t.id !== Number(unsafeId)).to.be.false;
      if (typeof t.id === 'number')
        expect(Number.isSafeInteger(t.id)).to.be.true;
    }
  });

  it('shouldHandleEvent still matches when the raw text holds an unsafe integer', () => {
    const text =
      '{"TransactionProcessed":{"transfers":[{"id":9007199254740993}]}}';
    expect(
      new EventParser().shouldHandleEvent(
        text,
        EventName.TransactionProcessedEventType
      )
    ).to.be.true;
  });

  it('parses TransactionExpired', () => {
    const event = raw(
      EventName.TransactionExpiredEventType,
      transactionExpiredJson
    ).parseAsTransactionExpiredEvent();

    expect(event).to.not.be.instanceOf(Error);
    expect(
      event.transactionExpiredPayload.transactionHash.transactionV1?.toHex()
    ).to.equal(
      transactionExpiredJson.TransactionExpired.transaction_hash.Version1
    );
  });

  it('parses FinalitySignature (V2)', () => {
    const event = raw(
      EventName.FinalitySignatureType,
      finalitySignatureJson
    ).parseAsFinalitySignatureEvent();

    expect(event).to.not.be.instanceOf(Error);
    const sig = event.finalitySignature;
    expect(sig.eraID).to.equal(14828);
    expect(sig.blockHeight).to.equal(3444515);
    expect(sig.publicKey.toHex()).to.equal(
      finalitySignatureJson.FinalitySignature.V2.public_key
    );
    // A V2 payload has no v1 origin; the wrong branch would populate this.
    expect(sig.originFinalitySignatureV1).to.be.undefined;
  });

  it('parses Fault', () => {
    const event = raw(EventName.FaultEventType, faultJson).parseAsFaultEvent();

    expect(event.fault.eraID).to.equal(14828);
    expect(event.fault.publicKey.toHex()).to.equal(faultJson.Fault.public_key);
  });

  // Fixture captured off a live 2.x node's event stream, so it pins the real
  // `Step` casing and the 2.x payload shape (no `execution_effect`).
  it('parses Step', () => {
    const event = raw(EventName.StepEventType, stepJson).parseAsStepEvent();

    expect(event.step.eraID).to.equal(671);
    expect(event.step.executionEffects).to.have.lengthOf(2);
    expect(event.step.executionEffects[0].key.toPrefixedString()).to.equal(
      'uref-209640fb9c827b9b5802a44d086f529ae4a64158c8ea9eab490debe97cb70e05-000'
    );
  });
});

describe('RawEvent — malformed payloads', () => {
  it.each([
    [
      'BlockAdded',
      () => {
        const json = structuredClone(blockAddedJson);
        json.BlockAdded.block.Version2.header.timestamp = ZLESS_TIMESTAMP;
        return raw(
          EventName.BlockAddedEventType,
          json
        ).parseAsBlockAddedEvent();
      }
    ],
    [
      'Fault',
      () => {
        const json = structuredClone(faultJson);
        json.Fault.timestamp = ZLESS_TIMESTAMP;
        return raw(EventName.FaultEventType, json).parseAsFaultEvent();
      }
    ],
    [
      'TransactionProcessed',
      () => {
        const json = structuredClone(transactionProcessedJson);
        json.TransactionProcessed.timestamp = ZLESS_TIMESTAMP;
        return raw(
          EventName.TransactionProcessedEventType,
          json
        ).parseAsTransactionProcessedEvent();
      }
    ]
  ])('%s: a Z-less timestamp is rejected', (_, parse) => {
    expectTimestampRejected(parse);
  });

  it('BlockAdded: an unrelated shape throws a descriptive error', () => {
    expect(() =>
      raw(EventName.BlockAddedEventType, {
        foo: 'bar'
      }).parseAsBlockAddedEvent()
    ).to.throw('Invalid JSON structure for BlockAddedEvent');
  });

  it('BlockAdded: present but incomplete throws rather than returning a partial block', () => {
    expect(() =>
      raw(EventName.BlockAddedEventType, {
        BlockAdded: {}
      }).parseAsBlockAddedEvent()
    ).to.throw();
  });

  // These four must throw, not return an Error: a returned Error is truthy, so
  // `parseEvent`'s `if (!parsed) throw` guard hands it back as the event.
  it('TransactionAccepted: unmatched shape throws', () => {
    expect(() =>
      raw(EventName.TransactionAcceptedEventType, {
        TransactionAccepted: { garbage: true }
      }).parseAsTransactionAcceptedEvent()
    ).to.throw('Failed to match any transaction structure');
  });

  it('TransactionExpired: unmatched shape throws', () => {
    expect(() =>
      raw(EventName.TransactionExpiredEventType, {
        TransactionExpired: { garbage: true }
      }).parseAsTransactionExpiredEvent()
    ).to.throw('Failed to match any transaction structure');
  });

  it('TransactionProcessed: unmatched shape throws', () => {
    expect(() =>
      raw(EventName.TransactionProcessedEventType, {
        TransactionProcessed: { garbage: true }
      }).parseAsTransactionProcessedEvent()
    ).to.throw('Failed to match any transaction structure');
  });

  it('FinalitySignature: a nil wrapper throws', () => {
    expect(() =>
      raw(EventName.FinalitySignatureType, {
        FinalitySignature: null
      }).parseAsFinalitySignatureEvent()
    ).to.throw('FinalitySignatureWrapper is nil');
  });

  it('the thrown parse error keeps the underlying failure as its cause', () => {
    let caught: unknown;
    try {
      raw(EventName.FinalitySignatureType, {
        FinalitySignature: null
      }).parseAsFinalitySignatureEvent();
    } catch (error) {
      caught = error;
    }

    expect((caught as Error).cause).to.be.instanceOf(Error);
    expect(((caught as Error).cause as Error).message).to.include(
      'FinalitySignatureWrapper is nil'
    );
  });
});
