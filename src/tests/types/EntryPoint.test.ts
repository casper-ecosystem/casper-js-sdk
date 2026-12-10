import { describe, it, expect } from 'vitest';

import { EntryPointAccess } from '../../types';

describe('EntryPointAccess', () => {
  it('reads and writes a groups list', () => {
    const access = EntryPointAccess.fromJSON({ Groups: ['admin'] })!;
    expect(access.groups).to.deep.equal(['admin']);
    expect(access.toJSON()).to.deep.equal({ Groups: ['admin'] });
  });

  it('reads and writes an empty groups list', () => {
    const access = EntryPointAccess.fromJSON({ Groups: [] })!;
    expect(access.groups).to.deep.equal([]);
    expect(access.toJSON()).to.deep.equal({ Groups: [] });
  });

  it.each([
    ['null groups', { Groups: null }],
    ['non-string element', { Groups: [1] }],
    ['string groups', { Groups: 'admin' }],
    ['extra key', { Groups: ['a'], Other: 1 }]
  ])('throws on %s', (_name, json) => {
    expect(() => EntryPointAccess.fromJSON(json)).to.throw(
      'Could not deserialize EntryPointAccess'
    );
  });

  it('reads Public and Template tokens', () => {
    expect(EntryPointAccess.fromJSON('Public')!.toJSON()).to.equal('Public');
    expect(EntryPointAccess.fromJSON('public')!.isPublic).to.equal(true);
    expect(EntryPointAccess.fromJSON('Template')!.toJSON()).to.equal(
      'Template'
    );
    expect(EntryPointAccess.fromJSON('template')!.isTemplate).to.equal(true);
  });

  it('throws on toJSON with no access set', () => {
    expect(() => new EntryPointAccess().toJSON()).to.throw(
      'EntryPointAccess has no access set'
    );
  });
});
