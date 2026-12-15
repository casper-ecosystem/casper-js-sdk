import { jsonObject, jsonMember, jsonArrayMember } from 'typedjson';
import { EntityAddr, URef } from './key';

/**
 * Represents a key that uniquely identifies the version of an entity, including both the entity version and the protocol version.
 */
@jsonObject
export class EntityVersionKey {
  /**
   * The version of the entity.
   */
  @jsonMember({ name: 'entity_version', constructor: Number })
  entityVersion: number;

  /**
   * The major version of the protocol used by the entity.
   */
  @jsonMember({ name: 'protocol_version_major', constructor: Number })
  protocolVersionMajor: number;

  /**
   * Creates a new instance of `EntityVersionKey` with an entity version and protocol version major.
   *
   * @param entityVersion The version of the entity.
   * @param protocolVersionMajor The major version of the protocol used by the entity.
   */
  constructor(entityVersion: number, protocolVersionMajor: number) {
    this.entityVersion = entityVersion;
    this.protocolVersionMajor = protocolVersionMajor;
  }
}

/**
 * Represents an entity version and its associated addressable entity hash.
 */
@jsonObject
export class EntityVersionAndHash {
  /**
   * The addressable entity hash associated with the entity.
   * This is used to uniquely identify an entity in a decentralized environment.
   */
  @jsonMember({
    name: 'entity_addr',
    constructor: EntityAddr,
    deserializer: json => EntityAddr.fromJSON(json),
    serializer: (value: EntityAddr) => value.toJSON()
  })
  addressableEntity: EntityAddr;

  /**
   * The key representing the version of the entity.
   */
  @jsonMember({
    name: 'entity_version_key',
    constructor: EntityVersionKey
  })
  entityVersionKey: EntityVersionKey;

  /**
   * Creates a new instance of `EntityVersionAndHash` with an addressable entity hash and an entity version key.
   *
   * @param addressableEntity The addressable entity hash for the entity.
   * @param entityVersionKey The version key of the entity.
   */
  constructor(
    addressableEntity: EntityAddr,
    entityVersionKey: EntityVersionKey
  ) {
    this.addressableEntity = addressableEntity;
    this.entityVersionKey = entityVersionKey;
  }
}

/**
 * Represents a user group with its associated name and users (identified by their URefs).
 */
@jsonObject
export class NamedUserGroup {
  /**
   * The name of the user group.
   */
  @jsonMember({ name: 'group_name', constructor: String })
  groupName: string;

  /**
   * A list of users in the group, represented by their URefs (Universal References).
   */
  @jsonArrayMember(URef, {
    name: 'group_users',
    serializer: (value?: URef[]) => (value ?? []).map(it => it.toJSON()),
    deserializer: (json: any) => {
      if (!json) return;
      return json.map((it: string) => URef.fromJSON(it));
    }
  })
  groupUsers: URef[];

  /**
   * Creates a new `NamedUserGroup` instance with a group name and a list of group users (URefs).
   *
   * @param groupName The name of the user group.
   * @param groupUsers The list of users in the group, identified by their URefs.
   */
  constructor(groupName: string, groupUsers: URef[]) {
    this.groupName = groupName;
    this.groupUsers = groupUsers;
  }
}

// Kept off the instance so the deprecated setter adds no own keys and leaves `versions` alone.
const assignedDisabledVersions = new WeakMap<Package, EntityVersionAndHash[]>();

const sameVersion = (a: EntityVersionKey, b: EntityVersionKey) =>
  a.entityVersion === b.entityVersion &&
  a.protocolVersionMajor === b.protocolVersionMajor;

const readGroups = (json: unknown): NamedUserGroup[] => {
  // typedjson calls a custom deserializer for an absent member too.
  if (json === undefined || json === null) return [];
  if (!Array.isArray(json)) {
    throw new Error('Invalid Package groups: expected an array');
  }
  return json.map(entry => {
    if (typeof entry === 'string') return new NamedUserGroup(entry, []);
    if (
      entry === null ||
      typeof entry !== 'object' ||
      typeof entry.group_name !== 'string' ||
      !Array.isArray(entry.group_users ?? [])
    ) {
      throw new Error('Invalid Package groups entry');
    }
    return new NamedUserGroup(
      entry.group_name,
      (entry.group_users ?? []).map((it: string) => URef.fromJSON(it))
    );
  });
};

/**
 * Represents a package with its versions and disabled versions, along with its lock status and associated groups.
 */
@jsonObject
export class Package {
  /**
   * A list of versions associated with this package.
   */
  @jsonArrayMember(EntityVersionAndHash, { name: 'versions' })
  versions: EntityVersionAndHash[];

  /**
   * The keys of the disabled versions of this package.
   */
  @jsonArrayMember(EntityVersionKey, { name: 'disabled_versions' })
  disabledVersionKeys?: EntityVersionKey[] = [];

  /**
   * The lock status of the package (e.g., whether it's locked or unlocked).
   */
  @jsonMember({ name: 'lock_status', constructor: String })
  lockStatus: string;

  /**
   * The user groups of the package. Group entries written as bare names read as groups with no users.
   */
  @jsonArrayMember(NamedUserGroup, {
    name: 'groups',
    deserializer: readGroups
  })
  userGroups?: NamedUserGroup[] = [];

  /**
   * @deprecated Use `userGroups`. Returns a new array of the group names; setting it keeps the
   * users of groups whose names it keeps.
   */
  get groups(): string[] {
    return (this.userGroups ?? []).map(g => g.groupName);
  }

  set groups(names: string[]) {
    const current = this.userGroups ?? [];
    this.userGroups = names.map(
      name =>
        current.find(g => g.groupName === name) ?? new NamedUserGroup(name, [])
    );
  }

  /**
   * @deprecated Use `disabledVersionKeys`. Returns the `versions` entries that are disabled,
   * then any assigned entry that `versions` does not hold.
   */
  get disabledVersions(): EntityVersionAndHash[] {
    const keys = this.disabledVersionKeys ?? [];
    const isDisabled = (v: EntityVersionAndHash) =>
      keys.some(k => sameVersion(k, v.entityVersionKey));
    const versions = this.versions ?? [];
    const assigned = (assignedDisabledVersions.get(this) ?? []).filter(
      v =>
        isDisabled(v) &&
        !versions.some(x => sameVersion(x.entityVersionKey, v.entityVersionKey))
    );
    return [...versions.filter(isDisabled), ...assigned];
  }

  set disabledVersions(value: EntityVersionAndHash[]) {
    assignedDisabledVersions.set(this, value);
    this.disabledVersionKeys = value.map(v => v.entityVersionKey);
  }
}
