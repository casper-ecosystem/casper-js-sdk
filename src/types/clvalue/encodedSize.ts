import type {
  CLType,
  CLTypeByteArray,
  CLTypeList,
  CLTypeMap,
  CLTypeOption,
  CLTypeResult,
  CLTypeTuple1,
  CLTypeTuple2,
  CLTypeTuple3
} from './cltype';
import { CLTypeDynamic, TypeID } from './cltype';
import type { CLValue } from './CLValue';

interface AnalysisCache {
  minSize: Map<CLType, number>;
  containsAny: Map<CLType, boolean>;
}

let activeCache: AnalysisCache | undefined;

/**
 * Runs `decode` with `minEncodedSize` and `containsAny` memoized until the outermost call
 * returns: nested decoders ask again for every element, and CLType fields are mutable, so
 * results must not outlive one decode.
 */
export function withTypeAnalysisCache<T>(decode: () => T): T {
  if (activeCache) return decode();
  activeCache = { minSize: new Map(), containsAny: new Map() };
  try {
    return decode();
  } finally {
    activeCache = undefined;
  }
}

/** Smallest number of bytes any value of `type` can encode to; a lower bound, never more. */
export function minEncodedSize(type: CLType): number {
  if (!activeCache) return computeMinEncodedSize(type);
  let size = activeCache.minSize.get(type);
  if (size === undefined) {
    size = computeMinEncodedSize(type);
    activeCache.minSize.set(type, size);
  }
  return size;
}

function computeMinEncodedSize(type: CLType): number {
  // A Dynamic value is a CLType tag plus its value, whatever type it wraps.
  if (type instanceof CLTypeDynamic) return 1;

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

/** Whether `type` has an `Any` anywhere in it, so a value may consume every remaining byte. */
export function containsAny(type: CLType): boolean {
  if (!activeCache) return computeContainsAny(type);
  let found = activeCache.containsAny.get(type);
  if (found === undefined) {
    found = computeContainsAny(type);
    activeCache.containsAny.set(type, found);
  }
  return found;
}

function computeContainsAny(type: CLType): boolean {
  if (type instanceof CLTypeDynamic) return false;
  const id = type.getTypeID();
  if (id === TypeID.Any) return true;
  if (id === TypeID.Option) return containsAny((type as CLTypeOption).inner);
  if (id === TypeID.List) {
    return containsAny((type as CLTypeList).elementsType);
  }
  if (id === TypeID.Map) {
    const t = type as CLTypeMap;
    return containsAny(t.key) || containsAny(t.val);
  }
  if (id === TypeID.Result) {
    const t = type as CLTypeResult;
    return containsAny(t.innerOk) || containsAny(t.innerErr);
  }
  if (id === TypeID.Tuple1) return containsAny((type as CLTypeTuple1).inner);
  if (id === TypeID.Tuple2) {
    const t = type as CLTypeTuple2;
    return containsAny(t.inner1) || containsAny(t.inner2);
  }
  if (id === TypeID.Tuple3) {
    const t = type as CLTypeTuple3;
    return (
      containsAny(t.inner1) || containsAny(t.inner2) || containsAny(t.inner3)
    );
  }
  return false;
}

/**
 * Whether a decoded value holds an `Any` value. A decoded `Any` consumes every remaining
 * byte, so this is what makes an exhausted input legitimate before the declared count.
 */
export function holdsAnyValue(value: CLValue): boolean {
  if (value.any) return true;
  if (value.option) {
    return value.option.inner !== null && holdsAnyValue(value.option.inner);
  }
  if (value.list) return value.list.elements.some(holdsAnyValue);
  if (value.map) {
    return value.map
      .getData()
      .some(t => holdsAnyValue(t.inner1) || holdsAnyValue(t.inner2));
  }
  if (value.result) return holdsAnyValue(value.result.inner);
  if (value.tuple1) return holdsAnyValue(value.tuple1.value());
  if (value.tuple2) return value.tuple2.value().some(holdsAnyValue);
  if (value.tuple3) return value.tuple3.value().some(holdsAnyValue);
  return false;
}
