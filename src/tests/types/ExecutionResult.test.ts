import { expect } from 'vitest';

import { InfoGetDeployResultV1Compatible } from '../../rpc';
import { TypedJSON } from 'typedjson';
import {
  ExecutionResult,
  ExecutionResultStatusData,
  ExecutionResultV2,
  SpeculativeExecutionResult
} from '../../types';
import { nativeBurnTransactionJson } from '../data';

describe('ExecutionResult', () => {
  it('should parse infoGetDeployResultV1Json to ExecutionResult', async function () {
    const infoGetDeployResultV1Json = {
      deploy: {
        hash: 'a2a4b37e33a04d5922e435e98ec8d555370a976eb7fa9913155a615fb2536649',
        header: {
          ttl: '30m',
          account:
            '020324b4bb39d5784e90ab616e0a69b0679efa6567efd15277c3cbf63ab2bc56946e',
          body_hash:
            'e9f37dd5a73a58a09694ae77f182fb6e2b5efc53a1605a70766cb94629125206',
          gas_price: 1,
          timestamp: '2024-12-04T10:26:37.952Z',
          chain_name: 'casper-test',
          dependencies: []
        },
        payment: {
          ModuleBytes: {
            args: [
              [
                'amount',
                {
                  bytes: '05005cb2ec22',
                  parsed: '150000000000',
                  cl_type: 'U512'
                }
              ]
            ],
            module_bytes: ''
          }
        },
        session: {
          StoredContractByHash: {
            args: [
              [
                'deployment_threshold',
                {
                  bytes: '01',
                  parsed: 1,
                  cl_type: 'U8'
                }
              ],
              [
                'key_management_threshold',
                {
                  bytes: '01',
                  parsed: 1,
                  cl_type: 'U8'
                }
              ],
              [
                'weights',
                {
                  bytes: '020000000202',
                  parsed: [2, 2],
                  cl_type: {
                    List: 'U8'
                  }
                }
              ],
              [
                'keys',
                {
                  bytes:
                    '02000000007f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba007dc2bcc676eba6196d16374e1a2dbfa1df336f779854d95a0b4e65de6d593158',
                  parsed: [
                    {
                      Account:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    },
                    {
                      Account:
                        'account-hash-7dc2bcc676eba6196d16374e1a2dbfa1df336f779854d95a0b4e65de6d593158'
                    }
                  ],
                  cl_type: {
                    List: 'Key'
                  }
                }
              ]
            ],
            hash: '676794cbbb35ff5642d0ae9c35302e244a7236a614d7e9ef58d0fb2cba6be3ed',
            entry_point: 'set_associated_keys'
          }
        },
        approvals: [
          {
            signer:
              '020324b4bb39d5784e90ab616e0a69b0679efa6567efd15277c3cbf63ab2bc56946e',
            signature:
              '027cdf87348450fe1e0418fda7036d6af847324115491cbbd237c947990a6ecd3b77cd667f9b4c0b163b157e72e9ca5a577dcbb3ab2596744e0419da58cb370d2f'
          }
        ]
      },
      api_version: '1.5.8',
      execution_results: [
        {
          result: {
            Success: {
              cost: '981979384',
              effect: {
                operations: [],
                transforms: [
                  {
                    key: 'account-hash-6174cf2e6f8fed1715c9a3bace9c50bfe572eecb763b0ed3f644532616452008',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-624dbe2395b9d9503fbee82162f1714ebff6b639f96d2084d26d944c354ec4c5',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-010c3fe81b7b862e50c77ef9a958a05bfa98444f26f96f23d37a13c96244cfb7',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-9824d60dc3a5c44a20b9fd260a412437933835b52fc683d8ae36e4ec2114843e',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-010c3fe81b7b862e50c77ef9a958a05bfa98444f26f96f23d37a13c96244cfb7',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-68b56afb28a42c3787326def04177eaa64ab31afdc7316e936f9ba1810019e4c',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-68b56afb28a42c3787326def04177eaa64ab31afdc7316e936f9ba1810019e4c',
                    transform: {
                      WriteCLValue: {
                        bytes: '06a9cbc26e5301',
                        parsed: '1457852173225',
                        cl_type: 'U512'
                      }
                    }
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: {
                      AddUInt512: '150000000000'
                    }
                  },
                  {
                    key: 'hash-676794cbbb35ff5642d0ae9c35302e244a7236a614d7e9ef58d0fb2cba6be3ed',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-ff9c3c0c447d2e3a79c02e13d048c03f6fac8a911fdc04118cc754c84ef6259e',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-ebeecefb82070e662a8e9bb128dfbb126567e91c07de5cbd08cb587222542156',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: {
                      WriteAccount:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    }
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: {
                      WriteAccount:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    }
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: {
                      WriteAccount:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    }
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: {
                      WriteAccount:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    }
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: {
                      WriteAccount:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    }
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: {
                      WriteAccount:
                        'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba'
                    }
                  },
                  {
                    key: 'deploy-a2a4b37e33a04d5922e435e98ec8d555370a976eb7fa9913155a615fb2536649',
                    transform: {
                      WriteDeployInfo: {
                        gas: '981979384',
                        from: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                        source:
                          'uref-68b56afb28a42c3787326def04177eaa64ab31afdc7316e936f9ba1810019e4c-007',
                        transfers: [],
                        deploy_hash:
                          'a2a4b37e33a04d5922e435e98ec8d555370a976eb7fa9913155a615fb2536649'
                      }
                    }
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-624dbe2395b9d9503fbee82162f1714ebff6b639f96d2084d26d944c354ec4c5',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-8cf5e4acf51f54eb59291599187838dc3bc234089c46fc6ca8ad17e762ae4401',
                    transform: 'Identity'
                  },
                  {
                    key: 'account-hash-7f3688d1dc6adff9ce5e3ec90628f88e2fb39b763724cbdf9a7f9f68de0205ba',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-010c3fe81b7b862e50c77ef9a958a05bfa98444f26f96f23d37a13c96244cfb7',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-9824d60dc3a5c44a20b9fd260a412437933835b52fc683d8ae36e4ec2114843e',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-010c3fe81b7b862e50c77ef9a958a05bfa98444f26f96f23d37a13c96244cfb7',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-68b56afb28a42c3787326def04177eaa64ab31afdc7316e936f9ba1810019e4c',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: {
                      WriteCLValue: {
                        bytes: '0467295a93',
                        parsed: '2472159591',
                        cl_type: 'U512'
                      }
                    }
                  },
                  {
                    key: 'balance-68b56afb28a42c3787326def04177eaa64ab31afdc7316e936f9ba1810019e4c',
                    transform: {
                      AddUInt512: '147527840409'
                    }
                  },
                  {
                    key: 'hash-010c3fe81b7b862e50c77ef9a958a05bfa98444f26f96f23d37a13c96244cfb7',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-9824d60dc3a5c44a20b9fd260a412437933835b52fc683d8ae36e4ec2114843e',
                    transform: 'Identity'
                  },
                  {
                    key: 'hash-010c3fe81b7b862e50c77ef9a958a05bfa98444f26f96f23d37a13c96244cfb7',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-90bb02441c92b44b6b97bdb094aa4e30f318a82ba189a3f78166c5742a1b20fe',
                    transform: 'Identity'
                  },
                  {
                    key: 'balance-98d945f5324f865243b7c02c0417ab6eac361c5c56602fd42ced834a1ba201b6',
                    transform: {
                      WriteCLValue: {
                        bytes: '00',
                        parsed: '0',
                        cl_type: 'U512'
                      }
                    }
                  },
                  {
                    key: 'balance-90bb02441c92b44b6b97bdb094aa4e30f318a82ba189a3f78166c5742a1b20fe',
                    transform: {
                      AddUInt512: '2472159591'
                    }
                  }
                ]
              },
              transfers: []
            }
          },
          block_hash:
            'ab96565a90981ec7c22020bec0be774297b4cc12fa5cb36f45e85c35251711d8'
        }
      ]
    };

    const info = InfoGetDeployResultV1Compatible.fromJSON(
      infoGetDeployResultV1Json
    );
    expect(info).exist;

    const result = ExecutionResult.fromV1(info!.executionResults[0].result);
    expect(result).exist;
  });
});

describe('ExecutionResult.fromJSON — nested result parse', () => {
  const v2 = () =>
    JSON.parse(
      JSON.stringify(nativeBurnTransactionJson.execution_info.execution_result)
    );

  it('parses the recorded Version2 result', () => {
    expect(ExecutionResult.fromJSON(v2()).originExecutionResultV2).to.exist;
  });

  it('stays lenient: an effect it cannot parse does not reject the result', () => {
    const json = v2();
    json.Version2.effects.push({
      key: 'futurekind-1111111111111111111111111111111111111111111111111111111111111111',
      kind: 'Identity'
    });

    expect(ExecutionResult.fromJSON(json).effects).to.have.lengthOf(
      json.Version2.effects.length
    );
  });
});

describe('ExecutionResult motes fields', () => {
  const v2 = (overrides: Record<string, unknown> = {}) => {
    const json = JSON.parse(
      JSON.stringify(nativeBurnTransactionJson.execution_info.execution_result)
    );
    Object.assign(json.Version2, overrides);
    return json;
  };
  const written = (json: any) =>
    ExecutionResult.toJSON(ExecutionResult.fromJSON(json)) as any;

  it('reads a numeric zero cost and writes it as "0"', () => {
    const json = v2({ cost: 0 });
    expect(ExecutionResult.fromJSON(json).cost).to.equal(0);
    expect(written(json).cost).to.equal('0');
  });

  it('reads a string zero cost and writes it as "0"', () => {
    const json = v2({ cost: '0' });
    expect(ExecutionResult.fromJSON(json).cost).to.equal(0);
    expect(written(json).cost).to.equal('0');
  });

  it('keeps zero refund and limit', () => {
    const json = v2({ refund: '0', limit: '0' });
    const result = ExecutionResult.fromJSON(json);
    expect(result.refund).to.equal(0);
    expect(result.limit).to.equal(0);
    const out = written(json);
    expect(out.refund).to.equal('0');
    expect(out.limit).to.equal('0');
  });

  it('parses a result without consumed and omits it on write', () => {
    const json = v2();
    delete json.Version2.consumed;
    const result = ExecutionResult.fromJSON(json);
    expect(result.consumed).to.equal(undefined);
    expect(result.originExecutionResultV2).to.exist;
    expect(result.originExecutionResultV2!.consumed).to.equal(undefined);
    expect(written(json)).to.not.have.property('consumed');
    expect(ExecutionResult.toJSON(ExecutionResult.fromJSON(json))).to.be.an(
      'object'
    );
  });

  it('reads a null limit as undefined and omits it on write', () => {
    const json = v2({ limit: null });
    expect(ExecutionResult.fromJSON(json).limit).to.equal(undefined);
    expect(written(json)).to.not.have.property('limit');
  });

  it('keeps normal values', () => {
    const json = v2({ consumed: '100000' });
    expect(ExecutionResult.fromJSON(json).consumed).to.equal(100000);
    expect(written(json).consumed).to.equal('100000');
  });
});

describe('ExecutionResult.fromV1 failure', () => {
  const failure = {
    Version1: {
      Failure: {
        effect: { operations: [], transforms: [] },
        transfers: [],
        cost: '2500000000',
        error_message: 'User error: 1'
      }
    }
  };

  it('fills cost, refund, price, payment, transfers and limit', () => {
    const result = ExecutionResult.fromJSON(
      JSON.parse(JSON.stringify(failure))
    );
    expect(result.cost).to.equal(2500000000);
    expect(result.consumed).to.equal(2500000000);
    expect(result.refund).to.equal(0);
    expect(result.currentPrice).to.equal(1);
    expect(result.payment).to.equal(null);
    expect(result.transfers).to.deep.equal([]);
    expect(result.limit).to.equal(0);
    expect(result.errorMessage).to.equal('User error: 1');
  });
});

describe('ExecutionResult V2 transfers round trip', () => {
  it('writes two {Version2} transfers that read back', () => {
    const json = JSON.parse(
      JSON.stringify(nativeBurnTransactionJson.execution_info.execution_result)
    );
    const mk = (amount: string, hash: string) => ({
      Version2: {
        amount,
        transaction_hash: { Version1: hash },
        from: {
          AccountHash:
            'account-hash-d9c89d3ef62f1c8c5f951d1e44f136f133b728ae7291ea5d4f36530b6f02a910'
        },
        gas: '0',
        id: 1,
        source:
          'uref-b27476d0aa1d55ce26512424b40b093e3057b4d79636f124a3a5e1a9f44733e8-007',
        target:
          'uref-654802c4a00cf5e05ecb5c57a7d7731b1f8fa50036c17b49a4b0a5e71dd35055-004',
        to: 'account-hash-c54c0a2fd689a68dd4114d4852fefa414d24d04f531176729070ca83bd924bea'
      }
    });
    const h1 =
      '683cbcf69dd1a029d4291e873d600566b50b40a7a40da2ba98e169971cd92ddd';
    const h2 =
      '783cbcf69dd1a029d4291e873d600566b50b40a7a40da2ba98e169971cd92ddd';
    json.Version2.transfers = [mk('100', h1), mk('200', h2)];

    const written = ExecutionResult.toJSON(
      ExecutionResult.fromJSON(json)
    ) as any;
    expect(written.transfers).to.deep.equal(json.Version2.transfers);

    // ExecutionResult.toJSON writes the unversioned shape, which only the typedjson reader accepts.
    const back = new TypedJSON(ExecutionResult).parse(written)!;
    const backV2 = ExecutionResult.fromJSON({
      Version2: new TypedJSON(ExecutionResultV2).toPlainJson(
        ExecutionResult.fromJSON(json).originExecutionResultV2!
      )
    });
    expect(backV2.transfers).to.have.lengthOf(2);
    expect(back.transfers.map(t => t.amount.toString())).to.deep.equal([
      '100',
      '200'
    ]);
    expect(
      back.transfers.map(t => t.transactionHash.transactionV1?.toHex())
    ).to.deep.equal([h1, h2]);
  });
});

describe('zero motes outside ExecutionResultV2', () => {
  const transfer = {
    Version2: {
      amount: '100',
      transaction_hash: {
        Version1:
          '683cbcf69dd1a029d4291e873d600566b50b40a7a40da2ba98e169971cd92ddd'
      },
      from: {
        AccountHash:
          'account-hash-d9c89d3ef62f1c8c5f951d1e44f136f133b728ae7291ea5d4f36530b6f02a910'
      },
      gas: '0',
      id: 1,
      source:
        'uref-b27476d0aa1d55ce26512424b40b093e3057b4d79636f124a3a5e1a9f44733e8-007',
      target:
        'uref-654802c4a00cf5e05ecb5c57a7d7731b1f8fa50036c17b49a4b0a5e71dd35055-004',
      to: null
    }
  };

  it('keeps a numeric zero V1 cost', () => {
    const serializer = new TypedJSON(ExecutionResultStatusData);
    const status = serializer.parse({
      effect: { operations: [], transforms: [] },
      transfers: [],
      cost: 0
    })!;
    expect(status.cost).to.equal(0);
    expect((serializer.toPlainJson(status) as any).cost).to.equal('0');
  });

  it('keeps zero limit and consumed on a speculative result and writes its transfers', () => {
    const serializer = new TypedJSON(SpeculativeExecutionResult);
    const result = serializer.parse({
      block_hash:
        '683cbcf69dd1a029d4291e873d600566b50b40a7a40da2ba98e169971cd92ddd',
      transfers: [transfer],
      limit: 0,
      consumed: 0,
      effects: [],
      messages: [],
      error: null
    })!;
    expect(result.limit).to.equal(0);
    expect(result.consumed).to.equal(0);
    const written = serializer.toPlainJson(result) as any;
    expect(written.limit).to.equal('0');
    expect(written.consumed).to.equal('0');
    expect(written.transfers).to.deep.equal([transfer]);
  });
});
