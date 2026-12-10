import { TypedJSON } from 'typedjson';
import { expect } from 'vitest';

import {
  StoredValue,
  DelegatorAllocation,
  ValidatorAllocation,
  NamedEntryPoint
} from '../../types';
import {
  stateItemResultV1Json,
  stateItemResultV2Json,
  eraInfoResultJson
} from '../data';

describe('Test StoredValue', () => {
  describe('era_info', () => {
    let storedValue: StoredValue | undefined;

    beforeEach(() => {
      storedValue = new TypedJSON(StoredValue).parse(eraInfoResultJson);
    });

    it('should parse the EraInfo JSON into a StoredValue instance', () => {
      expect(storedValue).to.be.an.instanceOf(StoredValue);
      expect(storedValue?.eraInfo).to.exist;
    });

    it('should contain valid seigniorage allocations', () => {
      const allocations = storedValue?.eraInfo?.seigniorageAllocations;
      expect(allocations, 'Seigniorage allocations should exist').to.exist;
      expect(allocations).to.have.lengthOf(20);
    });

    it('should ensure each allocation is an instance of the correct class', () => {
      const allocations = storedValue?.eraInfo?.seigniorageAllocations || [];
      allocations.forEach((allocation, index) => {
        if (allocation.delegator) {
          expect(allocation.delegator).to.be.an.instanceOf(DelegatorAllocation);
        } else if (allocation.validator) {
          expect(allocation.validator).to.be.an.instanceOf(ValidatorAllocation);
        } else {
          expect.fail(
            `Allocation at index ${index} does not have a delegator or validator property`
          );
        }
      });
    });
  });

  describe('entry_points', () => {
    describe('error handling', () => {
      it('should throw an error when provided with null JSON', () => {
        expect(() => NamedEntryPoint.fromJSON(null)).to.throw(
          'Invalid JSON provided for NamedEntryPoint'
        );
      });
    });

    describe('old structure (1.x format)', () => {
      let storedValue: StoredValue;
      let jsonEntryPoint: any;

      beforeAll(() => {
        storedValue = new TypedJSON(StoredValue).parse(
          stateItemResultV1Json.stored_value
        ) as StoredValue;
        jsonEntryPoint =
          stateItemResultV1Json.stored_value.Contract.entry_points[0];
      });

      it('should parse and map the entry point correctly for old structure', () => {
        const entryPoint = storedValue!.contract!.entryPoints[0]!;
        expect(entryPoint).to.exist;
        expect(entryPoint).to.be.instanceOf(NamedEntryPoint);

        expect(entryPoint.entryPoint.ret.toJSON()).to.deep.equal(
          jsonEntryPoint.ret
        );
        expect(entryPoint.entryPoint.name).to.deep.equal(jsonEntryPoint.name);
        expect(entryPoint.entryPoint.access.toJSON()).to.deep.equal(
          jsonEntryPoint.access
        );
        expect(entryPoint.entryPoint.access.isPublic).to.be.true;
        expect(entryPoint.entryPoint.entryPointType).to.deep.equal(
          jsonEntryPoint.entry_point_type
        );
      });
    });

    describe('Template access', () => {
      it('should correctly deserialize Template access in EntryPoint', () => {
        const json = {
          ret: 'U256',
          args: [],
          name: 'total_supply',
          access: 'Template',
          entry_point_type: 'Called'
        };

        const entryPoint = NamedEntryPoint.fromJSON(json);

        expect(entryPoint).to.exist;
        expect(entryPoint.entryPoint.access.isTemplate).to.be.true;
        expect(entryPoint.entryPoint.access.isPublic).to.be.false;
        expect(entryPoint.entryPoint.access.groups).to.be.null;
      });
    });

    describe('new structure (2.x format)', () => {
      let storedValue: StoredValue;
      let jsonEntryPoint: any;

      beforeAll(() => {
        storedValue = new TypedJSON(StoredValue).parse(
          stateItemResultV2Json.stored_value
        ) as StoredValue;
        jsonEntryPoint =
          stateItemResultV2Json.stored_value.Contract.entry_points[0];
      });

      it('should parse and map the entry point correctly for new structure', () => {
        const entryPoint = storedValue!.contract!.entryPoints[0]!;
        expect(entryPoint).to.exist;
        expect(entryPoint).to.be.instanceOf(NamedEntryPoint);

        expect(entryPoint.entryPoint.ret.toJSON()).to.deep.equal(
          jsonEntryPoint.entry_point.ret
        );
        expect(entryPoint.entryPoint.name).to.deep.equal(
          jsonEntryPoint.entry_point.name
        );
        expect(entryPoint.entryPoint.access.isPublic).to.be.true;
        expect(entryPoint.entryPoint.access.toJSON()).to.deep.equal(
          jsonEntryPoint.entry_point.access
        );
        expect(entryPoint.entryPoint.entryPointType).to.deep.equal(
          jsonEntryPoint.entry_point.entry_point_type
        );
      });
    });
  });
});

describe('StoredValue Transfer round trip', () => {
  const flatV1 = {
    deploy_hash:
      '683cbcf69dd1a029d4291e873d600566b50b40a7a40da2ba98e169971cd92ddd',
    from: 'account-hash-d9c89d3ef62f1c8c5f951d1e44f136f133b728ae7291ea5d4f36530b6f02a910',
    to: 'account-hash-c54c0a2fd689a68dd4114d4852fefa414d24d04f531176729070ca83bd924bea',
    source:
      'uref-b27476d0aa1d55ce26512424b40b093e3057b4d79636f124a3a5e1a9f44733e8-007',
    target:
      'uref-654802c4a00cf5e05ecb5c57a7d7731b1f8fa50036c17b49a4b0a5e71dd35055-004',
    amount: '193125900000000',
    gas: '0',
    id: 7
  };

  it('writes the flat V1 shape and parses it back', () => {
    const serializer = new TypedJSON(StoredValue);
    const input = { Transfer: flatV1 };
    const parsed = serializer.parse(input);
    expect(parsed?.transfer).to.exist;
    const out = serializer.toPlainJson(parsed!);
    expect(out).to.deep.equal(input);
    expect(serializer.parse(out)?.transfer?.amount.toString()).to.equal(
      flatV1.amount
    );
  });

  it('writes null to and id back as null', () => {
    const serializer = new TypedJSON(StoredValue);
    const input = { Transfer: { ...flatV1, to: null, id: null } };
    expect(serializer.toPlainJson(serializer.parse(input)!)).to.deep.equal(
      input
    );
  });
});
