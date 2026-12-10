import { afterEach, expect, vi } from 'vitest';

import { EventName, SseClient, SseError } from '../../sse';

// eventsource is mocked so these tests exercise SseClient's own wiring rather
// than a socket. The stand-in is declared inside the factory because `vi.mock`
// is hoisted above every top-level binding in the file.
vi.mock('eventsource', () => {
  class FakeEventSource {
    static lastInstance?: FakeEventSource;
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSED = 2;

    public readonly CONNECTING = 0;
    public readonly OPEN = 1;
    public readonly CLOSED = 2;
    public readyState = 0;
    public onmessage?: (event: MessageEvent<string>) => void;
    public onerror?: (event: { message?: string; code?: number }) => void;
    public closed = false;

    constructor(public readonly url: string) {
      FakeEventSource.lastInstance = this;
    }

    close(): void {
      this.closed = true;
      this.readyState = 2;
    }
  }

  return { EventSource: FakeEventSource, ErrorEvent: class {} };
});

interface FakeEventSource {
  url: string;
  closed: boolean;
  readyState: number;
  onmessage?: (event: MessageEvent<string>) => void;
  onerror?: (event: { message?: string; code?: number }) => void;
}

const lastStream = async (): Promise<FakeEventSource> => {
  const { EventSource } = (await import('eventsource')) as unknown as {
    EventSource: { lastInstance?: FakeEventSource };
  };

  if (!EventSource.lastInstance) throw new Error('no stream was opened');

  return EventSource.lastInstance;
};

describe('SseClient', () => {
  afterEach(() => vi.useRealTimers());

  it('should refuse a duplicate subscription and an unknown unsubscribe', () => {
    const client = new SseClient('http://localhost:9999/events');
    const handler = () => undefined;

    expect(client.subscribe(EventName.BlockAddedEventType, handler).ok).to.be
      .true;
    expect(client.subscribe(EventName.BlockAddedEventType, handler).ok).to.be
      .false;
    expect(client.unsubscribe(EventName.BlockAddedEventType).ok).to.be.true;
    expect(client.unsubscribe(EventName.BlockAddedEventType).ok).to.be.false;
  });

  it('should append start_from only when an event id is given', async () => {
    new SseClient('http://localhost:9999/events').start();
    expect((await lastStream()).url).to.equal('http://localhost:9999/events?');

    new SseClient('http://localhost:9999/events').start(42);
    expect((await lastStream()).url).to.equal(
      'http://localhost:9999/events?start_from=42'
    );

    new SseClient('http://localhost:9999/events?foo=bar').start(7);
    expect((await lastStream()).url).to.equal(
      'http://localhost:9999/events?foo=bar&start_from=7'
    );
  });

  it('should hand stream errors to the callback with the HTTP status attached', async () => {
    const client = new SseClient('http://localhost:9999/events');
    const errors: SseError[] = [];

    client.start(undefined, error => errors.push(error));
    (await lastStream()).onerror?.({ message: 'Unauthorized', code: 401 });

    expect(errors).to.have.lengthOf(1);
    // `isSseError`, not `instanceof`: under `target: es5` the emitted
    // `_super.call(this, …) || this` returns a plain Error, so `instanceof` is
    // false in the shipped bundle even though it holds under the test
    // transform's native classes.
    expect(SseError.isSseError(errors[0])).to.be.true;
    expect(errors[0].code).to.equal(401);
    expect(errors[0].message).to.equal('Unauthorized');
  });

  it('should keep the prototype chain intact so instanceof works in the bundle too', () => {
    const error = new SseError('boom', 401);

    expect(error instanceof SseError).to.be.true;
    expect(error instanceof Error).to.be.true;
    expect(SseError.isSseError(error)).to.be.true;
    expect(SseError.isSseError(new Error('boom'))).to.be.false;
    expect(SseError.isSseError(undefined)).to.be.false;
  });

  it('should report stream errors without throwing when no callback is supplied', async () => {
    const client = new SseClient('http://localhost:9999/events');
    client.start();
    const stream = await lastStream();
    const logged = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      // eventsource invokes onerror inside its own fetch promise chain, so a
      // throw here is either swallowed whole or escapes as an unhandled
      // rejection that kills the host process and pre-empts the reconnect.
      expect(() => stream.onerror?.({ code: 403 })).to.not.throw();
      expect(logged).toHaveBeenCalledTimes(1);
      expect(String(logged.mock.calls[0][0])).to.include('403');
    } finally {
      logged.mockRestore();
    }
  });

  it('should close the underlying stream on stop', async () => {
    const client = new SseClient('http://localhost:9999/events');
    client.start();
    client.stop();

    expect((await lastStream()).closed).to.be.true;
  });

  it('routes an incoming message only to the subscriber for its event type', async () => {
    const client = new SseClient('http://localhost:9999/events');
    const blockAdded: string[] = [];
    const apiVersion: string[] = [];

    client.subscribe(EventName.BlockAddedEventType, e =>
      blockAdded.push(e.data)
    );
    client.subscribe(EventName.APIVersionEventType, e =>
      apiVersion.push(e.data)
    );
    client.start();

    const payload = JSON.stringify({ BlockAdded: { block_hash: 'x' } });
    (await lastStream()).onmessage?.({
      data: payload,
      lastEventId: '5',
      type: 'message'
    } as MessageEvent<string>);

    expect(blockAdded).to.deep.equal([payload]);
    expect(apiVersion).to.have.lengthOf(0);
  });

  it('hands the subscriber a RawEvent carrying the message data and last-event-id', async () => {
    const client = new SseClient('http://localhost:9999/events');
    const received: { data: string; lastEventId: string }[] = [];

    client.subscribe(EventName.FaultEventType, e =>
      received.push({ data: e.data, lastEventId: e.lastEventId })
    );
    client.start();

    const payload = JSON.stringify({ Fault: {} });
    (await lastStream()).onmessage?.({
      data: payload,
      lastEventId: '99',
      type: 'message'
    } as MessageEvent<string>);

    expect(received).to.deep.equal([{ data: payload, lastEventId: '99' }]);
  });

  it('stops delivering to a handler once unsubscribed', async () => {
    const client = new SseClient('http://localhost:9999/events');
    const received: string[] = [];

    client.subscribe(EventName.FaultEventType, e => received.push(e.data));
    client.start();
    const stream = await lastStream();

    const message = {
      data: JSON.stringify({ Fault: {} }),
      lastEventId: '1',
      type: 'message'
    } as MessageEvent<string>;

    stream.onmessage?.(message);
    expect(received).to.have.lengthOf(1);

    client.unsubscribe(EventName.FaultEventType);
    stream.onmessage?.(message);
    expect(received).to.have.lengthOf(1);
  });

  it('keeps subscriptions across a manual reconnect, since they live on the client rather than the stream', async () => {
    // Calling `start()` again replaces the stream; subscriptions are kept.
    const client = new SseClient('http://localhost:9999/events');
    const received: string[] = [];

    client.subscribe(EventName.StepEventType, e =>
      received.push(e.lastEventId)
    );
    client.start();
    const firstStream = await lastStream();

    const message = (id: string) =>
      ({
        data: JSON.stringify({ Step: {} }),
        lastEventId: id,
        type: 'message'
      }) as MessageEvent<string>;

    firstStream.onmessage?.(message('1'));
    expect(received).to.deep.equal(['1']);

    client.start();
    const secondStream = await lastStream();
    expect(secondStream).to.not.equal(firstStream);
    expect(firstStream.closed).to.be.true;

    secondStream.onmessage?.(message('2'));
    expect(received).to.deep.equal(['1', '2']);
  });

  describe('handler errors and restart', () => {
    const message = (name: string) =>
      ({
        data: JSON.stringify({ [name]: {} }),
        lastEventId: '1',
        type: 'message'
      }) as MessageEvent<string>;

    it('keeps delivering to other subscribers when a handler throws', async () => {
      const client = new SseClient('http://localhost:9999/events');
      const steps: string[] = [];
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      try {
        client.subscribe(EventName.BlockAddedEventType, () => {
          throw new Error('boom');
        });
        client.subscribe(EventName.StepEventType, e => steps.push(e.data));
        client.start();
        const stream = await lastStream();

        stream.onmessage?.(message('BlockAdded'));
        stream.onmessage?.(message('Step'));

        expect(steps).to.have.lengthOf(1);
        expect(stream.closed).to.be.false;
      } finally {
        logged.mockRestore();
      }
    });

    it('does not let a handler error escape onmessage', async () => {
      const client = new SseClient('http://localhost:9999/events');
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      try {
        client.subscribe(EventName.BlockAddedEventType, () => {
          throw new Error('boom');
        });
        client.start();

        expect(() =>
          lastStream().then(s => s.onmessage?.(message('BlockAdded')))
        ).to.not.throw();
        const stream = await lastStream();
        expect(() => stream.onmessage?.(message('BlockAdded'))).to.not.throw();
      } finally {
        logged.mockRestore();
      }
    });

    it('reports a handler error through the callback as an SseError with its cause', async () => {
      const client = new SseClient('http://localhost:9999/events');
      const errors: SseError[] = [];
      const thrown = new Error('boom');

      client.subscribe(EventName.BlockAddedEventType, () => {
        throw thrown;
      });
      client.start(undefined, e => errors.push(e));
      (await lastStream()).onmessage?.(message('BlockAdded'));

      expect(errors).to.have.lengthOf(1);
      expect(SseError.isSseError(errors[0])).to.be.true;
      expect(errors[0].code).to.be.undefined;
      expect(errors[0].message).to.include('BlockAdded');
      expect(errors[0].message).to.include('boom');
      expect((errors[0] as Error & { cause?: unknown }).cause).to.equal(thrown);
    });

    it('logs a handler error when no callback is supplied', async () => {
      const client = new SseClient('http://localhost:9999/events');
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      try {
        client.subscribe(EventName.BlockAddedEventType, () => {
          throw new Error('boom');
        });
        client.start();
        (await lastStream()).onmessage?.(message('BlockAdded'));

        expect(logged).toHaveBeenCalledTimes(1);
        expect(String(logged.mock.calls[0][0])).to.include('boom');
      } finally {
        logged.mockRestore();
      }
    });

    it('does not throw when the error callback itself throws', async () => {
      const client = new SseClient('http://localhost:9999/events');
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      try {
        client.subscribe(EventName.BlockAddedEventType, () => {
          throw new Error('boom');
        });
        client.start(undefined, () => {
          throw new Error('callback failed');
        });
        const stream = await lastStream();

        expect(() => stream.onmessage?.(message('BlockAdded'))).to.not.throw();
        expect(logged).toHaveBeenCalledTimes(1);
      } finally {
        logged.mockRestore();
      }
    });

    it('closes the first stream when start is called again', async () => {
      const client = new SseClient('http://localhost:9999/events');
      const received: string[] = [];
      client.subscribe(EventName.StepEventType, e => received.push(e.data));

      client.start();
      const first = await lastStream();
      client.start();
      const second = await lastStream();

      expect(first.closed).to.be.true;
      expect(second).to.not.equal(first);
      expect(second.closed).to.be.false;
      second.onmessage?.(message('Step'));
      expect(received).to.have.lengthOf(1);
    });

    it('does not throw when stop is called before start', () => {
      expect(() =>
        new SseClient('http://localhost:9999/events').stop()
      ).to.not.throw();
    });
  });

  describe('reconnect', () => {
    const URL = 'http://localhost:9999/events';
    const msg = (id: string) =>
      ({
        data: JSON.stringify({ Step: {} }),
        lastEventId: id,
        type: 'message'
      }) as MessageEvent<string>;
    const quiet = () =>
      vi.spyOn(console, 'error').mockImplementation(() => undefined);

    it('reconnects after the fixed delay on a retryable error', async () => {
      vi.useFakeTimers();
      const logged = quiet();
      const errors: SseError[] = [];
      const client = new SseClient(URL);
      client.start(undefined, e => errors.push(e));
      const first = await lastStream();

      first.onerror?.({});
      expect(first.closed).to.be.true;
      expect(errors).to.have.lengthOf(1);

      vi.advanceTimersByTime(2999);
      expect(await lastStream()).to.equal(first);
      vi.advanceTimersByTime(1);
      expect(await lastStream()).to.not.equal(first);
      logged.mockRestore();
    });

    it('resumes from the highest seen id plus one', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.subscribe(EventName.StepEventType, () => undefined);
      client.start(10, () => undefined);
      const first = await lastStream();

      first.onmessage?.(msg('11'));
      first.onmessage?.(msg('12'));
      first.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=13`);
    });

    it('resumes after the latest id when the node’s u32 id wraps', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.subscribe(EventName.StepEventType, () => undefined);
      client.start(undefined, () => undefined);
      const first = await lastStream();

      first.onmessage?.(msg('4294967295'));
      first.onmessage?.(msg('0'));
      first.onmessage?.(msg('1'));
      first.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=2`);
    });

    it('resumes from 0 after the largest u32 id', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.subscribe(EventName.StepEventType, () => undefined);
      client.start(undefined, () => undefined);
      const first = await lastStream();

      first.onmessage?.(msg('4294967295'));
      first.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=0`);
    });

    it('reuses the eventId passed to start when no event arrived', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.start(10, () => undefined);
      (await lastStream()).onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=10`);
    });

    it('keeps the unchanged URL shape when there is no id at all', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.start(undefined, () => undefined);
      (await lastStream()).onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?`);
    });

    it('ignores a non-numeric last event id', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.subscribe(EventName.StepEventType, () => undefined);
      client.start(10, () => undefined);
      const first = await lastStream();

      first.onmessage?.(msg('abc'));
      first.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=10`);
    });

    it('does not retry a terminal error', async () => {
      vi.useFakeTimers();
      const errors: SseError[] = [];
      const client = new SseClient(URL);
      client.start(undefined, e => errors.push(e));
      const first = await lastStream();

      first.readyState = 2;
      first.onerror?.({ code: 401 });
      vi.advanceTimersByTime(10000);

      expect(await lastStream()).to.equal(first);
      expect(errors).to.have.lengthOf(1);
      expect(errors[0].code).to.equal(401);
    });

    it('cancels a pending reconnect on stop', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.start(undefined, () => undefined);
      const first = await lastStream();

      first.onerror?.({});
      client.stop();
      vi.advanceTimersByTime(3000);

      expect(await lastStream()).to.equal(first);
    });

    it('lets a start() from onError win over the pending reconnect', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      const onError = vi.fn(() => client.start(5, onError));
      client.start(undefined, onError);
      const first = await lastStream();

      first.onerror?.({});
      const second = await lastStream();
      expect(second.url).to.equal(`${URL}?start_from=5`);

      vi.advanceTimersByTime(3000);
      expect(await lastStream()).to.equal(second);
    });

    it('ignores a retryable error from a replaced stream', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.start(undefined, () => undefined);
      const first = await lastStream();
      client.start(undefined, () => undefined);
      const second = await lastStream();

      first.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect(await lastStream()).to.equal(second);
      expect(second.closed).to.be.false;
    });

    it('ignores an empty last event id', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      client.subscribe(EventName.StepEventType, () => undefined);
      client.start(10, () => undefined);
      const first = await lastStream();

      first.onmessage?.(msg(''));
      first.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=10`);
    });

    it('does not deliver or record events a stream emits after a handler restarted the client', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      const seen: string[] = [];
      client.subscribe(EventName.StepEventType, e => {
        seen.push(e.lastEventId);
        if (seen.length === 1) client.start(5, () => undefined);
      });
      client.start(undefined, () => undefined);
      const first = await lastStream();

      first.onmessage?.(msg('100'));
      first.onmessage?.(msg('101'));
      const second = await lastStream();
      second.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect(seen).to.have.lengthOf(1);
      expect((await lastStream()).url).to.equal(`${URL}?start_from=5`);
    });

    it('resumes from the restart point when onError restarts on a handler error', async () => {
      vi.useFakeTimers();
      const client = new SseClient(URL);
      let fail = true;
      client.subscribe(EventName.StepEventType, () => {
        if (fail) {
          fail = false;
          throw new Error('boom');
        }
      });
      const onError = vi.fn(() => client.start(5, () => undefined));
      client.start(undefined, onError);
      (await lastStream()).onmessage?.(msg('100'));

      const second = await lastStream();
      second.onmessage?.(msg('6'));
      second.onerror?.({});
      vi.advanceTimersByTime(3000);

      expect((await lastStream()).url).to.equal(`${URL}?start_from=7`);
    });

    it('stops delivering the rest of a chunk once a handler calls stop', async () => {
      const client = new SseClient(URL);
      const seen: string[] = [];
      client.subscribe(EventName.StepEventType, e => {
        seen.push(e.lastEventId);
        client.stop();
      });
      client.start();
      const stream = await lastStream();

      stream.onmessage?.(msg('1'));
      stream.onmessage?.(msg('2'));

      expect(seen).to.deep.equal(['1']);
    });

    it.each([
      ['a Symbol', Symbol('x'), 'Symbol(x)'],
      ['a null-prototype object', Object.create(null), 'unprintable']
    ])(
      'reports a handler that throws %s and keeps resuming correctly',
      async (_label, thrown, expected) => {
        vi.useFakeTimers();
        const client = new SseClient(URL);
        const errors: SseError[] = [];
        client.subscribe(EventName.StepEventType, () => {
          throw thrown;
        });
        client.start(3, e => errors.push(e));
        const first = await lastStream();

        expect(() => first.onmessage?.(msg('7'))).to.not.throw();
        expect(errors).to.have.lengthOf(1);
        expect(errors[0].message).to.include(expected);
        expect(errors[0].cause).to.equal(thrown);

        first.onerror?.({});
        vi.advanceTimersByTime(3000);
        expect((await lastStream()).url).to.equal(`${URL}?start_from=8`);
      }
    );

    it('logs the original error when the error callback throws', async () => {
      const logged = quiet();
      const client = new SseClient(URL);
      client.start(undefined, () => {
        throw new Error('callback failed');
      });
      const stream = await lastStream();
      stream.readyState = 2;
      stream.onerror?.({ message: 'stream broke', code: 502 });

      expect(logged).toHaveBeenCalledTimes(1);
      const reported = logged.mock.calls[0].find(arg =>
        SseError.isSseError(arg)
      );
      expect(reported?.message).to.equal('stream broke');
      expect(reported?.code).to.equal(502);
      logged.mockRestore();
    });

    it('strips a fragment from the endpoint', async () => {
      new SseClient('http://h/events#x').start(7);
      expect((await lastStream()).url).to.equal('http://h/events?start_from=7');
    });

    it.each([-1, 1.5, NaN])(
      'rejects eventId %s without opening a stream',
      async bad => {
        const client = new SseClient(URL);
        client.start();
        const before = await lastStream();

        expect(() => client.start(bad)).to.throw(/eventId/);
        expect(await lastStream()).to.equal(before);
        expect(before.closed).to.be.false;
      }
    );

    describe('start id given as a string', () => {
      const asId = (value: unknown) => value as number;

      it.each([
        ['1234', '1234'],
        ['007', '7']
      ])('accepts %j', async (id, sent) => {
        new SseClient(URL).start(asId(id));

        expect((await lastStream()).url).to.equal(`${URL}?start_from=${sent}`);
      });

      it('reuses it when no event arrived before the reconnect', async () => {
        vi.useFakeTimers();
        const client = new SseClient(URL);
        client.start(asId('10'), () => undefined);
        (await lastStream()).onerror?.({});
        vi.advanceTimersByTime(3000);

        expect((await lastStream()).url).to.equal(`${URL}?start_from=10`);
      });

      it('resumes after the last event like a numeric id', async () => {
        vi.useFakeTimers();
        const client = new SseClient(URL);
        client.subscribe(EventName.StepEventType, () => undefined);
        client.start(asId('10'), () => undefined);
        const first = await lastStream();

        first.onmessage?.(msg('11'));
        first.onerror?.({});
        vi.advanceTimersByTime(3000);

        expect((await lastStream()).url).to.equal(`${URL}?start_from=12`);
      });

      it.each(['9007199254740993', '12a', '', '-1', '1.5', ' 12', '0x10'])(
        'rejects %j',
        id => {
          expect(() => new SseClient(URL).start(asId(id))).to.throw(
            `eventId must be a non-negative safe integer, got ${id}`
          );
        }
      );

      it.each([-1, 1.5, NaN, null])('still rejects %j', id => {
        expect(() => new SseClient(URL).start(asId(id))).to.throw(
          'eventId must be a non-negative safe integer'
        );
      });
    });
  });
});
