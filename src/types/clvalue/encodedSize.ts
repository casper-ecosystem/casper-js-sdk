import type {
  CLType,
  CLTypeByteArray,
  CLTypeTuple1,
  CLTypeTuple2,
  CLTypeTuple3
} from './cltype';
import { TypeID } from './cltype';

/** Smallest number of bytes any value of `type` can encode to; a lower bound, never more. */
export function minEncodedSize(type: CLType): number {
  switch (type.getTypeID()) {
    case TypeID.Unit:
    case TypeID.Any:
      return 0;
    case TypeID.Bool:
    case TypeID.U8:
    case TypeID.U128:
    case TypeID.U256:
    case TypeID.U512:
    case TypeID.Key:
    case TypeID.PublicKey:
    case TypeID.Option:
    case TypeID.Result:
      return 1;
    case TypeID.I32:
    case TypeID.U32:
    case TypeID.String:
    case TypeID.List:
    case TypeID.Map:
      return 4;
    case TypeID.I64:
    case TypeID.U64:
      return 8;
    case TypeID.URef:
      return 33;
    case TypeID.ByteArray:
      return (type as CLTypeByteArray).size;
    case TypeID.Tuple1:
      return minEncodedSize((type as CLTypeTuple1).inner);
    case TypeID.Tuple2: {
      const t = type as CLTypeTuple2;
      return minEncodedSize(t.inner1) + minEncodedSize(t.inner2);
    }
    case TypeID.Tuple3: {
      const t = type as CLTypeTuple3;
      return (
        minEncodedSize(t.inner1) +
        minEncodedSize(t.inner2) +
        minEncodedSize(t.inner3)
      );
    }
    default:
      return 1;
  }
}
