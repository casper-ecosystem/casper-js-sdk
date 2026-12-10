import { afterEach, expect, vi } from 'vitest';

import { SseClient, SseError } from '../../sse';

// Runs SseClient against the real `eventsource`, with only `fetch` stubbed, so
// the library's own reconnect timer is in play.
const encoder = new TextEncoder();

const streamResponse = (url: string, chunks: string[], hang = false) => {
  const queue = chunks.map(chunk => encoder.encode(chunk));
  return {
    url,
    status: 200,
    redirected: false,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'content-type' ? 'text/event-stream' : null
    },
    body: {
      getReader: () => ({
        read: () =>
          queue.length > 0
            ? Promise.resolve({ done: false as const, value: queue.shift() })
            : hang
              ? new Promise<never>(() => {
                  // A stream that stays open.
                })
              : Promise.resolve({ done: true as const, value: undefined }),
        cancel: () => Promise.resolve()
      })
    }
  };
};

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

describe('SseClient with the real eventsource', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('leaves no timer from a replaced stream, whatever retry the node advertised', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fetch = vi.fn((url: string) =>
      Promise.resolve(
        fetch.mock.calls.length === 1
          ? streamResponse(url, ['retry: 2000000000\nid: 41\ndata: {}\n\n'])
          : streamResponse(url, [], true)
      )
    );
    vi.stubGlobal('fetch', fetch);
    const errors: SseError[] = [];
    const client = new SseClient('http://localhost:9999/events');

    client.start(undefined, e => errors.push(e));
    await settle();
    expect(errors).to.have.lengthOf(1);
    vi.advanceTimersByTime(3000);
    await settle();
    expect(fetch).toHaveBeenCalledTimes(2);

    client.stop();
    await settle();
    expect(vi.getTimerCount()).to.equal(0);
  });

  it('does not report a replaced stream’s queued 401 to the new callback', async () => {
    const unauthorized = (url: string) => ({
      ...streamResponse(url, []),
      status: 401
    });
    const fetch = vi.fn((url: string) =>
      Promise.resolve(
        fetch.mock.calls.length === 1
          ? unauthorized(url)
          : streamResponse(url, [], true)
      )
    );
    vi.stubGlobal('fetch', fetch);
    const client = new SseClient('http://localhost:9999/events');
    const errors: SseError[] = [];

    client.start(undefined, () => undefined);
    client.start(undefined, e => {
      errors.push(e);
      client.stop();
    });
    await settle();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(errors).to.have.lengthOf(0);
    client.stop();
  });

  it('still reports a terminal error on the current stream', async () => {
    const fetch = vi.fn((url: string) =>
      Promise.resolve({ ...streamResponse(url, []), status: 401 })
    );
    vi.stubGlobal('fetch', fetch);
    const client = new SseClient('http://localhost:9999/events');
    const errors: SseError[] = [];

    client.start(undefined, e => errors.push(e));
    await settle();

    expect(errors).to.have.lengthOf(1);
    expect(errors[0].code).to.equal(401);
  });

  it('reconnects once, from the next event id, after the stream ends', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fetch = vi.fn((url: string) =>
      Promise.resolve(
        fetch.mock.calls.length === 1
          ? streamResponse(url, ['id: 41\ndata: {}\n\n'])
          : streamResponse(url, [], true)
      )
    );
    vi.stubGlobal('fetch', fetch);
    const client = new SseClient('http://localhost:9999/events');

    client.start(undefined, () => undefined);
    await settle();
    vi.advanceTimersByTime(3000);
    await settle();
    vi.advanceTimersByTime(10000);
    await settle();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(fetch.mock.calls[1][0])).to.equal(
      'http://localhost:9999/events?start_from=42'
    );
    client.stop();
  });
});
