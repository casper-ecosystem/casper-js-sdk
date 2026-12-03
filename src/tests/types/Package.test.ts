/* eslint-disable @typescript-eslint/no-deprecated -- covers the deprecated accessors */
import { expect } from 'vitest';
import { TypedJSON } from 'typedjson';

import {
  EntityAddr,
  EntityVersionAndHash,
  EntityVersionKey,
  NamedUserGroup,
  Package
} from '../../types';

const H = 'ab'.repeat(32);
const A1 = `entity-contract-${'11'.repeat(32)}`;
const A2 = `entity-contract-${'22'.repeat(32)}`;
const UREF = `uref-${H}-007`;

const nodePackage = () => ({
  versions: [
    {
      entity_version_key: { protocol_version_major: 2, entity_version: 1 },
      entity_addr: A1
    },
    {
      entity_version_key: { protocol_version_major: 2, entity_version: 2 },
      entity_addr: A2
    }
  ],
  disabled_versions: [{ protocol_version_major: 2, entity_version: 1 }],
  groups: [{ group_name: 'admins', group_users: [UREF] }],
  lock_status: 'Unlocked'
});

const parse = (json: unknown) => new TypedJSON(Package).parse(json)!;

describe('Package', () => {
  it('reads groups in the node shape', () => {
    const pkg = parse(nodePackage());
    expect(pkg.userGroups[0]).to.be.instanceOf(NamedUserGroup);
    expect(pkg.userGroups[0].groupName).to.equal('admins');
    expect(pkg.userGroups[0].groupUsers[0].toPrefixedString()).to.equal(UREF);
    expect(pkg.groups).to.deep.equal(['admins']);
  });

  it('reads disabled versions as keys and as the matching versions', () => {
    const pkg = parse(nodePackage());
    expect(pkg.disabledVersionKeys).to.have.length(1);
    expect(pkg.disabledVersionKeys[0]).to.be.instanceOf(EntityVersionKey);
    expect(pkg.disabledVersionKeys[0].protocolVersionMajor).to.equal(2);
    expect(pkg.disabledVersionKeys[0].entityVersion).to.equal(1);
    expect(pkg.disabledVersions).to.have.length(1);
    expect(pkg.disabledVersions[0]).to.be.instanceOf(EntityVersionAndHash);
    expect(
      pkg.disabledVersions[0].addressableEntity.toPrefixedString()
    ).to.equal(A1);
  });

  it('round-trips to the node shape', () => {
    const json = nodePackage();
    expect(new TypedJSON(Package).toPlainJson(parse(json))).to.deep.equal(json);
  });

  it('reads a missing or null groups member as no groups', () => {
    const strict = new TypedJSON(Package, {
      errorHandler: e => {
        throw e;
      }
    });
    const withoutGroups: Record<string, unknown> = nodePackage();
    delete withoutGroups.groups;
    for (const json of [withoutGroups, { ...nodePackage(), groups: null }]) {
      expect(strict.parse(json)!.userGroups).to.deep.equal([]);
    }

    const pkg = parse(nodePackage());
    pkg.userGroups = undefined;
    expect(strict.parse(strict.toPlainJson(pkg))!.groups).to.deep.equal([]);
  });

  it('handles empty groups and disabled versions', () => {
    const pkg = parse({
      ...nodePackage(),
      groups: [],
      disabled_versions: []
    });
    expect(pkg.userGroups).to.deep.equal([]);
    expect(pkg.groups).to.deep.equal([]);
    expect(pkg.disabledVersions).to.deep.equal([]);
  });

  it('keeps the deprecated groups setter working', () => {
    const pkg = parse(nodePackage());
    pkg.groups = ['a'];
    expect(pkg.userGroups).to.have.length(1);
    expect(pkg.userGroups[0]).to.be.instanceOf(NamedUserGroup);
    expect(pkg.userGroups[0].groupName).to.equal('a');
    expect(pkg.userGroups[0].groupUsers).to.deep.equal([]);
  });

  it('keeps existing group users when the deprecated groups setter is used', () => {
    const pkg = parse(nodePackage());
    pkg.groups = [...pkg.groups, 'b'];
    expect(pkg.userGroups!.map(g => g.groupName)).to.deep.equal([
      'admins',
      'b'
    ]);
    expect(pkg.userGroups![0].groupUsers[0].toPrefixedString()).to.equal(UREF);
    expect(pkg.userGroups![1].groupUsers).to.deep.equal([]);
  });

  it('reads groups written as names', () => {
    const pkg = parse({ ...nodePackage(), groups: ['admins'] });
    expect(pkg.groups).to.deep.equal(['admins']);
    expect(pkg.userGroups![0].groupUsers).to.deep.equal([]);
  });

  it('rejects a malformed group entry', () => {
    const strict = new TypedJSON(Package, {
      errorHandler: e => {
        throw e;
      }
    });
    expect(() => strict.parse({ ...nodePackage(), groups: [null] })).to.throw(
      'Invalid Package groups'
    );
    expect(() =>
      strict.parse({ ...nodePackage(), groups: [{ group_users: [] }] })
    ).to.throw('Invalid Package groups');
  });

  it('reads back what the deprecated disabledVersions setter set', () => {
    const entry = new EntityVersionAndHash(
      EntityAddr.fromPrefixedString(A2),
      new EntityVersionKey(2, 2)
    );
    const pkg = new Package();
    pkg.disabledVersions = [entry];
    expect(pkg.disabledVersions).to.deep.equal([entry]);
    expect(pkg.disabledVersionKeys).to.deep.equal([entry.entityVersionKey]);
    expect(pkg.versions).to.be.undefined;
    expect(Object.keys(pkg)).to.deep.equal([
      'disabledVersionKeys',
      'userGroups'
    ]);
  });
});
