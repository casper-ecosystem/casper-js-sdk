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
import {
  infoGetDeployJson,
  nativeBurnTransactionJson
} from '../data/rpc_response';
import { nonCanonicalDeploysJson } from '../data';
import { expectTimestampRejected, ZLESS_TIMESTAMP } from '../timestamp';

const causeMessages = (error: unknown): string[] =>
  error instanceof Error ? [error.message, ...causeMessages(error.cause)] : [];

const thrownBy = (parse: () => unknown): Error => {
  try {
    parse();
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected the parse to throw');
};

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

  it('TransactionProcessed: reads a transfer id above 2^53', () => {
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

    const transfers = new RawEvent(
      EventName.TransactionProcessedEventType,
      text,
      '1'
    ).parseAsTransactionProcessedEvent().transactionProcessedPayload
      .executionResult.transfers;

    expect(transfers[0].exactId).to.equal(unsafeId);
    expect(transfers[0].id).to.equal(Number(unsafeId));
  });

  const deployProcessedWithTransferId = (id: string): string =>
    JSON.stringify({
      DeployProcessed: {
        deploy_hash:
          '84ad4a6aa15ac60810c854f8463fa83f1fecd1f4ec51088cd22baf7da47bbdf5',
        account:
          '02033300ef2194d8cc8a2074130d0c58f2b10faae9cec3adc25d2a3e96c806ed1f54',
        timestamp: '2024-06-05T14:01:32.621Z',
        ttl: '30m',
        block_hash:
          'd2469afeb99130f0be7c9ce230a84149e6d756e306ef8cf5b8a49d5182e41676',
        execution_result: {
          Success: {
            cost: '100000000',
            transfers: [],
            effect: {
              operations: [],
              transforms: [
                {
                  key: 'account-hash-fbab6b8ac6befe3d2f2f4c0cc6497796a2a661d77dbf19e2cfe789e3c08b86d9',
                  transform: {
                    WriteTransfer: {
                      id: '__ID__',
                      to: null,
                      gas: '0',
                      from: 'account-hash-d9c89d3ef62f1c8c5f951d1e44f136f133b728ae7291ea5d4f36530b6f02a910',
                      amount: '1',
                      source:
                        'uref-b27476d0aa1d55ce26512424b40b093e3057b4d79636f124a3a5e1a9f44733e8-007',
                      target:
                        'uref-654802c4a00cf5e05ecb5c57a7d7731b1f8fa50036c17b49a4b0a5e71dd35055-004',
                      deploy_hash:
                        '84ad4a6aa15ac60810c854f8463fa83f1fecd1f4ec51088cd22baf7da47bbdf5'
                    }
                  }
                }
              ]
            }
          }
        }
      }
    }).replace('"__ID__"', id);

  const parseWriteTransfer = (text: string) =>
    new RawEvent(EventName.DeployProcessedEventType, text, '1')
      .parseAsDeployProcessedEvent()
      .deployProcessed.executionResult.success!.effect.transforms[0].transform.parseAsWriteTransfer()!;

  const writeTransferId = (text: string): unknown =>
    parseWriteTransfer(text).id;

  it('parses DeployProcessed with its WriteTransfer', () => {
    expect(writeTransferId(deployProcessedWithTransferId('7'))).to.equal(7);
  });

  it('DeployProcessed: reads a WriteTransfer id above 2^53', () => {
    const unsafeId = '9007199254740993';
    const text = deployProcessedWithTransferId(unsafeId);
    expect(text).to.contain(`"id":${unsafeId}`);

    expect(writeTransferId(text)).to.equal(Number(unsafeId));
    expect(parseWriteTransfer(text).exactId).to.equal(unsafeId);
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

  it('TransactionAccepted: a deploy that fails validation throws with the validation reason', () => {
    const deploy = structuredClone(infoGetDeployJson.deploy);
    deploy.header.gas_price = 2;

    const error = thrownBy(() =>
      raw(EventName.TransactionAcceptedEventType, {
        TransactionAccepted: { Deploy: deploy }
      }).parseAsTransactionAcceptedEvent()
    );

    expect(error.message).to.include(
      'Failed to match any transaction structure'
    );
    expect(error.message).to.include('Invalid deploy hash or body hash');
  });

  it('TransactionProcessed: an effect with a key kind this SDK does not know still yields the event', () => {
    const json = structuredClone(transactionProcessedJson) as any;
    const executionResult = structuredClone(
      nativeBurnTransactionJson.execution_info.execution_result
    ) as any;
    executionResult.Version2.effects.push({
      key: 'futurekind-1111111111111111111111111111111111111111111111111111111111111111',
      kind: 'Identity'
    });
    json.TransactionProcessed.execution_result = executionResult;

    const event = raw(
      EventName.TransactionProcessedEventType,
      json
    ).parseAsTransactionProcessedEvent();

    const { effects } = event.transactionProcessedPayload.executionResult;
    expect(effects).to.have.length(
      nativeBurnTransactionJson.execution_info.execution_result.Version2.effects
        .length + 1
    );
  });

  it('TransactionProcessed: a payload that fails to parse throws naming it, with the reason', () => {
    const json = structuredClone(transactionProcessedJson) as any;
    json.TransactionProcessed.execution_result = { Version2: { garbage: 1 } };

    const error = thrownBy(() =>
      raw(
        EventName.TransactionProcessedEventType,
        json
      ).parseAsTransactionProcessedEvent()
    );

    const messages = causeMessages(error);
    expect(messages.join(' | ')).to.not.include('Cannot read properties');
    expect(error.message).to.include('TransactionProcessedPayload');
    // The underlying reason travels as the innermost cause.
    expect(messages.at(-1)).to.not.include('TransactionProcessedPayload');
    expect(error.message).to.include(messages.at(-1)!);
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

  it('TransactionAccepted: reads a deploy whose argument bytes are not canonical', () => {
    const deploy = nonCanonicalDeploysJson.nonAsciiStringFrom5x;

    expect(() =>
      raw(EventName.TransactionAcceptedEventType, {
        TransactionAccepted: { Deploy: deploy }
      }).parseAsTransactionAcceptedEvent()
    ).to.not.throw();
  });

  it('TransactionAccepted: rejects that deploy with tampered argument bytes', () => {
    const deploy = structuredClone(
      nonCanonicalDeploysJson.nonAsciiStringFrom5x
    ) as any;
    const arg = deploy.session.StoredContractByName.args[0][1];
    arg.bytes = arg.bytes.slice(0, -2) + '00';

    expect(() =>
      raw(EventName.TransactionAcceptedEventType, {
        TransactionAccepted: { Deploy: deploy }
      }).parseAsTransactionAcceptedEvent()
    ).to.throw();
  });
});

describe('deploy validation', () => {
  const validDeploy = () => structuredClone(infoGetDeployJson.deploy) as any;

  const twoVariantDeploy = () => {
    const deploy = validDeploy();
    deploy.session.Transfer = { args: [] };
    return deploy;
  };

  const tamperedDeploy = () => {
    const deploy = validDeploy();
    const amount = deploy.session.StoredContractByHash.args.find(
      ([name]: [string]) => name === 'amount'
    )[1];
    amount.bytes = '0101';
    amount.parsed = '1';
    return deploy;
  };

  const deployAccepted = (deploy: unknown) =>
    raw(EventName.DeployAcceptedEventType, { DeployAccepted: deploy });

  const transactionAccepted = (deploy: unknown) =>
    raw(EventName.TransactionAcceptedEventType, {
      TransactionAccepted: { Deploy: deploy }
    });

  // The shape the TransactionWrapper path rejects, so only the
  // DeployAcceptedEvent fallback can parse it.
  const transactionAcceptedFallback = (deploy: unknown) =>
    raw(EventName.TransactionAcceptedEventType, {
      TransactionAccepted: { DeployAccepted: deploy }
    });

  it('DeployAccepted: a valid deploy yields the event', () => {
    const event = deployAccepted(validDeploy()).parseAsDeployAcceptedEvent();

    expect(event.deployAccepted.hash.toHex()).to.equal(
      infoGetDeployJson.deploy.hash
    );
  });

  it('DeployAccepted: a deploy with two session variants throws', () => {
    expect(
      thrownBy(() =>
        deployAccepted(twoVariantDeploy()).parseAsDeployAcceptedEvent()
      ).message
    ).to.include('Error parsing event data');
  });

  it('TransactionAccepted: a deploy with two session variants throws through the fallback', () => {
    expect(
      thrownBy(() =>
        transactionAcceptedFallback(
          twoVariantDeploy()
        ).parseAsTransactionAcceptedEvent()
      ).message
    ).to.include('Error deserializing TransactionAcceptedEvent');
  });

  it('DeployAccepted: a tampered amount throws', () => {
    expect(
      thrownBy(() =>
        deployAccepted(tamperedDeploy()).parseAsDeployAcceptedEvent()
      ).message
    ).to.include('Error parsing event data');
  });

  describe('DeployAccepted: deploys whose argument bytes are not canonical', () => {
    const accepted = (deploy: unknown) =>
      raw(EventName.DeployAcceptedEventType, {
        DeployAccepted: deploy
      }).parseAsDeployAcceptedEvent();

    it.each([
      'canonical',
      'nonAsciiStringFrom5x',
      'trailingByteAfterU8',
      'duplicateArgName',
      'listCountExceedsBytes',
      'optionTag2'
    ] as const)('%s parses', name => {
      const json = nonCanonicalDeploysJson[name];

      expect(accepted(json).deployAccepted.hash.toHex()).to.equal(json.hash);
    });

    it('rejects tampered argument bytes', () => {
      const deploy = structuredClone(
        nonCanonicalDeploysJson.nonAsciiStringFrom5x
      ) as any;
      const arg = deploy.session.StoredContractByName.args[0][1];
      arg.bytes = arg.bytes.slice(0, -2) + '00';

      expect(() => accepted(deploy)).to.throw();
    });
  });

  it('TransactionAccepted: a tampered amount throws through the fallback', () => {
    expect(
      thrownBy(() =>
        transactionAcceptedFallback(
          tamperedDeploy()
        ).parseAsTransactionAcceptedEvent()
      ).message
    ).to.include('Error deserializing TransactionAcceptedEvent');
  });

  it('TransactionAccepted: a valid deploy yields a transaction through the fallback', () => {
    const event =
      transactionAcceptedFallback(
        validDeploy()
      ).parseAsTransactionAcceptedEvent();

    expect(
      event.transactionAcceptedPayload.transaction.hash.deploy?.toHex()
    ).to.equal(infoGetDeployJson.deploy.hash);
  });

  it('TransactionAccepted: a valid deploy yields a transaction with the deploy hash', () => {
    const event =
      transactionAccepted(validDeploy()).parseAsTransactionAcceptedEvent();

    expect(
      event.transactionAcceptedPayload.transaction.hash.deploy?.toHex()
    ).to.equal(infoGetDeployJson.deploy.hash);
  });
});
