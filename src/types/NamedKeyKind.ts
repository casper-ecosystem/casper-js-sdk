import { jsonMember, jsonObject } from 'typedjson';

import { Args } from './Args';
import { deserializeArgs, serializeArgs } from './SerializationUtils';

// Must stay out of `Transform.ts`, which imports back from `TransformRaw.ts`:
// typedjson resolves the `() => NamedKeyKind` thunk while decorating, and a
// cycle through that thunk is a TDZ error at import.
/**
 * Represents a named key transformation in a transaction.
 *
 * @deprecated The node writes CLValues, not Args; use `NamedKeyValue`.
 */
@jsonObject
export class NamedKeyKind {
  /**
   * The named key transformation data represented as `Args`.
   */
  @jsonMember(() => Args, {
    deserializer: deserializeArgs,
    serializer: (args: Args) => serializeArgs(args, false)
  })
  public namedKey: Args;

  /**
   * The name of the key represented as `Args`.
   */
  @jsonMember(() => Args, {
    deserializer: deserializeArgs,
    serializer: (args: Args) => serializeArgs(args, false)
  })
  public name: Args;
}
