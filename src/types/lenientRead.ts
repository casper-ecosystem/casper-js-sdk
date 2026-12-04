let depth = 0;

/** Runs `read` with undecodable deploy arguments read as `undefined`. For node-sent deploys only. */
export function readLeniently<T>(read: () => T): T {
  depth++;
  try {
    return read();
  } finally {
    depth--;
  }
}

export const isLenientRead = (): boolean => depth > 0;
