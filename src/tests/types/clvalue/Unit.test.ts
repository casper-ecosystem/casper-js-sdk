import { expect } from 'vitest';
import { CLValueUnit, CLValueParser, CLValue } from '../../../types';

describe('Unit implementation tests', () => {
  it('Unit value() should return proper value', () => {
    const unit = new CLValueUnit();
    expect(unit.getValue()).to.be.deep.eq(null);
  });

  it('fromJSON() / toJSON()', () => {
    const unit = CLValue.newCLUnit();
    const json = CLValueParser.toJSON(unit);
    const expectedJson = JSON.parse('{"bytes":"","cl_type":"Unit"}');

    expect(json).to.be.deep.eq(expectedJson);
    expect(CLValueParser.fromJSON(expectedJson)).to.be.deep.eq(unit);
  });

  it('fromBytes() consumes nothing and returns the whole source as remainder', () => {
    const source = Uint8Array.from([1, 2, 3]);
    const { result, bytes } = CLValueUnit.fromBytes(source);

    expect(result).to.be.deep.eq(new CLValueUnit());
    expect(bytes).to.be.deep.eq(source);
  });
});
