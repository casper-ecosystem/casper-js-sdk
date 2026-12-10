import { expect, vi } from 'vitest';
import sinon from 'sinon';

import {
  HttpHandler,
  ErrProcessHttpRequest,
  HttpError,
  RpcRequest,
  Method
} from '../../rpc';

describe('HttpHandler', () => {
  const endpoint = 'http://localhost:7777/rpc';
  const mockRpcResponse = {
    jsonrpc: '2.0',
    id: '1',
    result: { api_version: '1.0' }
  };
  const mockRequest = RpcRequest.defaultRpcRequest(Method.GetStatus, {});

  let fetchStub: sinon.SinonStub;

  beforeEach(() => {
    fetchStub = sinon.stub(global, 'fetch');
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('constructor', () => {
    it('should default to axios client', () => {
      const handler = new HttpHandler(endpoint);
      expect((handler as any).client).to.equal('axios');
    });

    it('should accept fetch as explicit client', () => {
      const handler = new HttpHandler(endpoint, 'fetch');
      expect((handler as any).client).to.equal('fetch');
    });

    it('should create an axios instance when client is axios', () => {
      const handler = new HttpHandler(endpoint, 'axios');
      expect((handler as any).httpClient).to.not.be.undefined;
    });

    it('should not create an axios instance when client is fetch', () => {
      const handler = new HttpHandler(endpoint, 'fetch');
      expect((handler as any).httpClient).to.be.undefined;
    });
  });

  describe('setCustomHeaders', () => {
    it('should store custom headers', () => {
      const handler = new HttpHandler(endpoint);
      handler.setCustomHeaders({ 'X-Custom-Header': 'value' });
      expect((handler as any).customHeaders).to.deep.equal({
        'X-Custom-Header': 'value'
      });
    });
  });

  describe('setReferrer', () => {
    it('should store referrer', () => {
      const handler = new HttpHandler(endpoint);
      handler.setReferrer('http://referrer.example.com');
      expect((handler as any).referrer).to.equal('http://referrer.example.com');
    });
  });

  describe('processCall — fetch client', () => {
    it('should return the response body on success', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'fetch');
      const result = await handler.processCall(mockRequest);

      expect(result).to.deep.equal(mockRpcResponse);
    });

    it('should send a POST request to the configured endpoint', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'fetch');
      await handler.processCall(mockRequest);

      expect(fetchStub.calledOnce).to.be.true;
      expect(fetchStub.firstCall.args[0]).to.equal(endpoint);
      expect(fetchStub.firstCall.args[1].method).to.equal('POST');
    });

    it('should include Content-Type header', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'fetch');
      await handler.processCall(mockRequest);

      expect(fetchStub.firstCall.args[1].headers['Content-Type']).to.equal(
        'application/json'
      );
    });

    it('should include custom headers in the request', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'fetch');
      handler.setCustomHeaders({ 'X-Api-Key': 'secret' });
      await handler.processCall(mockRequest);

      expect(fetchStub.firstCall.args[1].headers['X-Api-Key']).to.equal(
        'secret'
      );
    });

    it('should include referrer in the request when set', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'fetch');
      handler.setReferrer('http://referrer.example.com');
      await handler.processCall(mockRequest);

      expect(fetchStub.firstCall.args[1].referrer).to.equal(
        'http://referrer.example.com'
      );
    });

    it('should not include referrer when not set', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'fetch');
      await handler.processCall(mockRequest);

      expect(fetchStub.firstCall.args[1].referrer).to.be.undefined;
    });

    it('should throw HttpError on 4xx response', async () => {
      fetchStub.resolves(
        new Response('Not Found', { status: 404, statusText: 'Not Found' })
      );

      const handler = new HttpHandler(endpoint, 'fetch');

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected HttpError to be thrown');
      } catch (err) {
        expect(HttpError.isHttpError(err)).to.be.true;
        expect((err as HttpError).statusCode).to.equal(404);
      }
    });

    it('should throw HttpError on 5xx response', async () => {
      fetchStub.resolves(
        new Response('Internal Server Error', {
          status: 500,
          statusText: 'Internal Server Error'
        })
      );

      const handler = new HttpHandler(endpoint, 'fetch');

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected HttpError to be thrown');
      } catch (err) {
        expect(HttpError.isHttpError(err)).to.be.true;
        expect((err as HttpError).statusCode).to.equal(500);
      }
    });

    it('should throw a generic Error on network failure', async () => {
      fetchStub.rejects(new TypeError('Failed to fetch'));

      const handler = new HttpHandler(endpoint, 'fetch');

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected Error to be thrown');
      } catch (err) {
        expect(HttpError.isHttpError(err)).to.be.false;
        expect((err as Error).message).to.include(
          ErrProcessHttpRequest.message
        );
      }
    });

    it('attaches the original failure as the error cause', async () => {
      const underlying = new Error('socket hang up');
      fetchStub.rejects(underlying);
      const handler = new HttpHandler(endpoint, 'fetch');

      try {
        await handler.processCall(mockRequest);
        expect.fail('expected the call to reject');
      } catch (err) {
        // Consumers match on this message, so wrapping must not replace it.
        expect((err as Error).message).to.include(
          ErrProcessHttpRequest.message
        );
        const cause = (err as Error).cause as Error;
        expect(cause).to.not.equal(underlying);
        expect(cause.name).to.equal(underlying.name);
        expect(cause.message).to.equal(underlying.message);
      }
    });
  });

  describe('processCall — axios client', () => {
    it('should return the response body on success', async () => {
      fetchStub.resolves(
        new Response(JSON.stringify(mockRpcResponse), { status: 200 })
      );

      const handler = new HttpHandler(endpoint, 'axios');
      const result = await handler.processCall(mockRequest);

      expect(result).to.deep.equal(mockRpcResponse);
    });

    it('should throw HttpError on 4xx response', async () => {
      fetchStub.resolves(
        new Response('Not Found', { status: 404, statusText: 'Not Found' })
      );

      const handler = new HttpHandler(endpoint, 'axios');

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected HttpError to be thrown');
      } catch (err) {
        expect(HttpError.isHttpError(err)).to.be.true;
        expect((err as HttpError).statusCode).to.equal(404);
      }
    });

    it('should throw HttpError on 5xx response', async () => {
      fetchStub.resolves(
        new Response('Internal Server Error', {
          status: 500,
          statusText: 'Internal Server Error'
        })
      );

      const handler = new HttpHandler(endpoint, 'axios');

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected HttpError to be thrown');
      } catch (err) {
        expect(HttpError.isHttpError(err)).to.be.true;
        expect((err as HttpError).statusCode).to.equal(500);
      }
    });

    it('should throw a generic Error on network failure', async () => {
      fetchStub.rejects(new TypeError('Failed to fetch'));

      const handler = new HttpHandler(endpoint, 'axios');

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected Error to be thrown');
      } catch (err) {
        expect(HttpError.isHttpError(err)).to.be.false;
        expect((err as Error).message).to.include(
          ErrProcessHttpRequest.message
        );
      }
    });

    it('should use the fetch adapter (no follow-redirects dependency)', () => {
      const handler = new HttpHandler(endpoint, 'axios');
      const axiosInstance = (handler as any).httpClient;
      expect(axiosInstance.defaults.adapter).to.equal('fetch');
    });
  });

  describe('request timeout and response-size cap', () => {
    const clients = ['fetch', 'axios'] as const;

    const stallUntilAborted = () => {
      let signal: AbortSignal | undefined;
      fetchStub.callsFake((input: any, init?: RequestInit) => {
        signal = init?.signal ?? input?.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError'))
          );
        });
      });
      return () => signal;
    };

    const streamOf = (bytes: number, headers?: Record<string, string>) =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new Uint8Array(bytes).fill(0x20));
            c.close();
          }
        }),
        { status: 200, headers }
      );

    it('has a 300 000 ms timeout and a 64 MiB cap by default', () => {
      const handler = new HttpHandler(endpoint) as any;
      expect(handler.requestTimeout).to.equal(300000);
      expect(handler.maxResponseSize).to.equal(67108864);
    });

    for (const client of clients) {
      describe(client, () => {
        it('rejects a stalled request after the timeout and aborts the signal', async () => {
          const getSignal = stallUntilAborted();
          const handler = new HttpHandler(endpoint, client);
          handler.setRequestTimeout(50);

          try {
            await handler.processCall(mockRequest);
            expect.fail('Expected a timeout');
          } catch (err) {
            expect((err as Error).message).to.include(
              ErrProcessHttpRequest.message
            );
            expect((err as Error).message).to.match(/timed? ?out|abort/i);
          }
          expect(getSignal()?.aborted).to.be.true;
        });

        it('rejects a body over the cap streamed without content-length', async () => {
          fetchStub.callsFake(async () => streamOf(11));
          const handler = new HttpHandler(endpoint, client);
          handler.setMaxResponseSize(10);

          try {
            await handler.processCall(mockRequest);
            expect.fail('Expected a size error');
          } catch (err) {
            expect((err as Error).message).to.include('exceeds');
            expect((err as Error).message).to.include('10');
          }
        });

        it('resolves a body of exactly the cap', async () => {
          const exact = '{"id":"1"}';
          expect(exact.length).to.equal(10);
          fetchStub.callsFake(async () => new Response(exact, { status: 200 }));
          const handler = new HttpHandler(endpoint, client);
          handler.setMaxResponseSize(10);

          const result = await handler.processCall(mockRequest);
          expect(result).to.deep.equal({ id: '1' });
        });
      });
    }

    for (const client of clients) {
      it(`${client}: rejects on Content-Length over the cap before reading the body`, async () => {
        // The body itself fits, so only the declared length can reject it.
        fetchStub.callsFake(
          async () =>
            new Response('{"id":"1"}', {
              status: 200,
              headers: { 'content-length': '11' }
            })
        );
        const handler = new HttpHandler(endpoint, client);
        handler.setMaxResponseSize(10);

        try {
          await handler.processCall(mockRequest);
          expect.fail('Expected a size error');
        } catch (err) {
          expect((err as Error).message).to.include('exceeds');
          expect((err as Error).message).to.include('10');
        }
      });

      it(`${client}: times out when the body stalls after the headers`, async () => {
        fetchStub.callsFake(async (input: any, init?: RequestInit) => {
          const signal: AbortSignal | undefined = init?.signal ?? input?.signal;
          const body = new ReadableStream<Uint8Array>({
            start(c) {
              c.enqueue(new TextEncoder().encode('{"id":'));
              signal?.addEventListener('abort', () =>
                c.error(new DOMException('aborted', 'AbortError'))
              );
            }
          });
          return new Response(body, { status: 200 });
        });
        const handler = new HttpHandler(endpoint, client);
        handler.setRequestTimeout(50);

        try {
          await handler.processCall(mockRequest);
          expect.fail('Expected a timeout');
        } catch (err) {
          expect((err as Error).message).to.include(
            ErrProcessHttpRequest.message
          );
          expect((err as Error).message).to.match(/timed? ?out|abort/i);
        }
      }, 2000);
    }

    describe('without response body streams', () => {
      class NoStreamResponse extends Response {
        get body() {
          return null;
        }
      }

      for (const client of clients) {
        it(`${client}: reads the whole body and still enforces the cap`, async () => {
          sinon.replace(globalThis, 'Response', NoStreamResponse as any);
          const handler = new HttpHandler(endpoint, client);
          handler.setMaxResponseSize(10);

          fetchStub.callsFake(
            async () => new NoStreamResponse('{"id":"1"}', { status: 200 })
          );
          expect(await handler.processCall(mockRequest)).to.deep.equal({
            id: '1'
          });

          // 10 characters, 12 UTF-8 bytes
          fetchStub.callsFake(
            async () => new NoStreamResponse('{"a":"éé"}', { status: 200 })
          );
          try {
            await handler.processCall(mockRequest);
            expect.fail('Expected a size error');
          } catch (err) {
            expect((err as Error).message).to.include('exceeds');
            expect((err as Error).message).to.include('10');
          }
        });
      }
    });

    it('setMaxResponseSize rejects non-positive-integer input', () => {
      const handler = new HttpHandler(endpoint);
      for (const bad of [0, -1, NaN, 1.5, Infinity]) {
        expect(() => handler.setMaxResponseSize(bad)).to.throw(RangeError);
      }
      expect(() => handler.setMaxResponseSize(1)).to.not.throw();
    });

    const RANGE_MESSAGE =
      'request timeout must be 0 (off) or an integer from 1 to 2147483647 ms';

    it.each([2147483648, Number.MAX_SAFE_INTEGER, -1, 1.5, NaN, Infinity])(
      'rejects a timeout of %s',
      ms => {
        const handler = new HttpHandler(endpoint);

        expect(() => handler.setRequestTimeout(ms)).to.throw(
          RangeError,
          RANGE_MESSAGE
        );
      }
    );

    it.each([0, 1, 2147483647])('accepts a timeout of %s', ms => {
      const handler = new HttpHandler(endpoint);

      expect(() => handler.setRequestTimeout(ms)).to.not.throw();
    });

    for (const client of clients) {
      it(`${client}: resolves a prompt response with the largest timeout`, async () => {
        fetchStub.callsFake(
          async () => new Response('{"id":"1"}', { status: 200 })
        );
        const handler = new HttpHandler(endpoint, client);
        handler.setRequestTimeout(2147483647);

        expect(await handler.processCall(mockRequest)).to.deep.equal({
          id: '1'
        });
      });
    }

    for (const client of clients) {
      describe(`${client}: fake-timer timeouts`, () => {
        beforeEach(() => {
          vi.useFakeTimers();
        });
        afterEach(() => {
          vi.useRealTimers();
        });

        it(`${client}: never times out when the timeout is 0`, async () => {
          fetchStub.callsFake(
            () =>
              new Promise(resolve => {
                setTimeout(
                  () => resolve(new Response('{"id":"1"}', { status: 200 })),
                  400_000
                );
              })
          );
          const handler = new HttpHandler(endpoint, client);
          handler.setRequestTimeout(0);

          const pending = handler.processCall(mockRequest);
          await vi.advanceTimersByTimeAsync(400_000);

          expect(await pending).to.deep.equal({ id: '1' });
          expect(vi.getTimerCount()).to.equal(0);
        });

        it(`${client}: times out at the 300 s default`, async () => {
          stallUntilAborted();
          const handler = new HttpHandler(endpoint, client);

          let outcome: Error | undefined;
          const pending = handler
            .processCall(mockRequest)
            .catch(err => (outcome = err as Error));

          await vi.advanceTimersByTimeAsync(299_999);
          expect(outcome).to.equal(undefined);

          await vi.advanceTimersByTimeAsync(1);
          await pending;
          expect(outcome?.message).to.include(
            client === 'fetch'
              ? 'timed out after 300000 ms'
              : 'timeout of 300000ms exceeded'
          );
        });
      });
    }
  });
  describe('redirect policy', () => {
    const clients = ['fetch', 'axios'] as const;
    const rpcUrl = 'https://n.example/rpc';
    const redirect = (status: number, location?: string) =>
      new Response(null, {
        status,
        headers: location ? { location } : {}
      });
    const ok = () =>
      new Response(JSON.stringify(mockRpcResponse), { status: 200 });

    const answer = (
      ...responses: Array<(input?: unknown, init?: RequestInit) => Response>
    ) => {
      let i = 0;
      fetchStub.callsFake(async (input, init) =>
        responses[Math.min(i++, responses.length - 1)](input, init)
      );
    };

    const inspect = async (n: number) => {
      const [input, init] = fetchStub.getCall(n).args;
      const req = input instanceof Request ? input : undefined;
      const headers = new Headers(init?.headers ?? req?.headers);
      return {
        url: String(req?.url ?? input),
        method: String(init?.method ?? req?.method),
        headers,
        redirect: init?.redirect ?? req?.redirect,
        body: req ? await req.clone().text() : String(init?.body)
      };
    };

    for (const client of clients) {
      describe(client, () => {
        const make = (
          headers: Record<string, string> = { 'X-Api-Key': 'K' }
        ) => {
          const handler = new HttpHandler(rpcUrl, client);
          handler.setCustomHeaders(headers);
          return handler;
        };

        const rejection = async (handler: HttpHandler) => {
          try {
            await handler.processCall(mockRequest);
          } catch (err) {
            return err as Error;
          }
          return expect.fail('expected the call to reject');
        };

        it('leaves redirects to the platform without custom headers', async () => {
          answer(ok);
          const handler = new HttpHandler(rpcUrl, client);
          await handler.processCall(mockRequest);

          expect(fetchStub.callCount).to.equal(1);
          const init = fetchStub.getCall(0).args[1];
          const req = fetchStub.getCall(0).args[0];
          const mode =
            init?.redirect ??
            (req instanceof Request ? req.redirect : undefined);
          expect([undefined, 'follow']).to.include(mode);
        });

        it('keeps custom headers on a same-origin 307', async () => {
          answer(() => redirect(307, 'https://n.example/rpc2'), ok);
          const result = await make().processCall(mockRequest);

          expect(result).to.deep.equal(mockRpcResponse);
          expect(fetchStub.callCount).to.equal(2);
          const first = await inspect(0);
          const second = await inspect(1);
          expect(second.url).to.equal('https://n.example/rpc2');
          expect(second.method).to.equal('POST');
          expect(second.body).to.equal(first.body);
          expect(second.headers.get('x-api-key')).to.equal('K');
          expect([first.redirect, second.redirect]).to.deep.equal([
            'manual',
            'manual'
          ]);
        });

        it('drops custom headers on a cross-origin 308', async () => {
          answer(() => redirect(308, 'https://evil.example/rpc'), ok);
          await make().processCall(mockRequest);

          expect(fetchStub.callCount).to.equal(2);
          const first = await inspect(0);
          const second = await inspect(1);
          expect(second.url).to.equal('https://evil.example/rpc');
          expect(second.method).to.equal('POST');
          expect(second.body).to.equal(first.body);
          expect(second.headers.has('x-api-key')).to.be.false;
          expect([first.redirect, second.redirect]).to.deep.equal([
            'manual',
            'manual'
          ]);
        });

        it('treats a scheme downgrade as cross-origin', async () => {
          answer(() => redirect(307, 'http://n.example/rpc'), ok);
          await make().processCall(mockRequest);

          expect((await inspect(1)).headers.has('x-api-key')).to.be.false;
        });

        it('resolves a relative Location against the current URL', async () => {
          answer(() => redirect(307, '/rpc2'), ok);
          await make().processCall(mockRequest);

          const second = await inspect(1);
          expect(second.url).to.equal('https://n.example/rpc2');
          expect(second.headers.get('x-api-key')).to.equal('K');
        });

        it('rejects after the 5th redirect', async () => {
          answer(() => redirect(307, '/loop'));
          const err = await rejection(make());

          expect(err.message).to.include('too many redirects');
          expect(fetchStub.callCount).to.equal(6);
        });

        it('rejects 301/302/303 with an HttpError', async () => {
          for (const status of [301, 302, 303]) {
            fetchStub.resetHistory();
            answer(() => redirect(status, 'https://n.example/elsewhere'));
            const err = await rejection(make());

            expect(HttpError.isHttpError(err)).to.be.true;
            expect((err as HttpError).statusCode).to.equal(status);
            expect(fetchStub.callCount).to.equal(1);
          }
        });

        describe('cancels the body of a redirect it does not return', () => {
          // Like a real fetch, an abort releases the body as a cancel does.
          const openRedirect = (status: number, location?: string) => {
            const state = { cancelled: false };
            const respond = (input?: unknown, init?: RequestInit) => {
              const signal =
                init?.signal ??
                (input instanceof Request ? input.signal : undefined);
              signal?.addEventListener('abort', () => {
                state.cancelled = true;
              });
              const body = new ReadableStream<Uint8Array>({
                cancel() {
                  state.cancelled = true;
                }
              });
              return new Response(body, {
                status,
                headers: location ? { location } : {}
              });
            };
            return { state, respond };
          };

          it('when it follows the redirect', async () => {
            const hop = openRedirect(307, '/rpc2');
            answer(hop.respond, ok);
            await make().processCall(mockRequest);

            expect(hop.state.cancelled).to.be.true;
          });

          it.each([
            ['a 302', 302, '/rpc2'],
            ['a 307 without Location', 307, undefined]
          ])('when it rejects %s', async (_name, status, location) => {
            const hop = openRedirect(status, location);
            answer(hop.respond);
            await rejection(make());

            expect(hop.state.cancelled).to.be.true;
          });

          it('when it rejects too many redirects', async () => {
            const hops = Array.from({ length: 6 }, () =>
              openRedirect(307, '/loop')
            );
            answer(...hops.map(hop => hop.respond));
            await rejection(make());

            expect(hops.map(hop => hop.state.cancelled)).to.deep.equal(
              hops.map(() => true)
            );
          });
        });

        it('rejects a 307 without Location', async () => {
          answer(() => redirect(307));
          const err = await rejection(make());

          expect(HttpError.isHttpError(err)).to.be.true;
          expect((err as HttpError).statusCode).to.equal(307);
        });

        it('rejects an opaque redirect', async () => {
          answer(() => {
            const res = new Response(null, { status: 200 });
            Object.defineProperty(res, 'type', { value: 'opaqueredirect' });
            Object.defineProperty(res, 'status', { value: 0 });
            return res;
          });
          const err = await rejection(make());

          expect(err.message).to.include('redirect');
        });

        it('rejects a non-2xx answer with an HttpError carrying its status', async () => {
          for (const status of [401, 500]) {
            answer(
              () => new Response('{"oops":1}', { status, statusText: 'X' })
            );
            const err = await rejection(make());

            expect(HttpError.isHttpError(err)).to.be.true;
            expect((err as HttpError).statusCode).to.equal(status);
          }
        });

        it('resolves a relative endpoint against the page location', async () => {
          // Browsers already have a location; Node gets a stand-in.
          if (typeof globalThis.location === 'undefined') {
            vi.stubGlobal('location', { href: 'https://n.example/app/' });
          }
          try {
            answer(ok);
            const handler = new HttpHandler('/rpc', client);
            handler.setCustomHeaders({ 'X-Api-Key': 'K' });

            await handler.processCall(mockRequest);

            const first = await inspect(0);
            expect(first.url).to.equal(
              new URL('/rpc', globalThis.location.href).toString()
            );
            expect(first.headers.get('x-api-key')).to.equal('K');
          } finally {
            vi.unstubAllGlobals();
          }
        });

        const makePlatform = (headers?: Record<string, string>) => {
          const handler = make(headers);
          handler.setRedirectPolicy('platform');
          return handler;
        };

        it("'platform' sends custom headers and leaves redirects to the platform", async () => {
          answer(ok);
          const result = await makePlatform().processCall(mockRequest);

          expect(result).to.deep.equal(mockRpcResponse);
          expect(fetchStub.callCount).to.equal(1);
          const sent = await inspect(0);
          expect(sent.headers.get('x-api-key')).to.equal('K');
          expect([undefined, 'follow']).to.include(sent.redirect);
        });

        it("'platform' changes nothing when no header is set", async () => {
          answer(ok);
          await makePlatform({}).processCall(mockRequest);

          expect(fetchStub.callCount).to.equal(1);
          expect([undefined, 'follow']).to.include((await inspect(0)).redirect);
        });

        it("returns to 'same-origin' when set back", async () => {
          answer(ok);
          const handler = makePlatform();
          handler.setRedirectPolicy('same-origin');
          await handler.processCall(mockRequest);

          expect((await inspect(0)).redirect).to.equal('manual');
        });

        it('rejects an unknown redirect policy', () => {
          expect(() => make().setRedirectPolicy('strict' as any)).to.throw(
            TypeError,
            "redirect policy must be 'same-origin' or 'platform'"
          );
        });

        it('names the way out when the platform hides a redirect', async () => {
          answer(() => {
            const res = new Response(null, { status: 200 });
            Object.defineProperty(res, 'type', { value: 'opaqueredirect' });
            Object.defineProperty(res, 'status', { value: 0 });
            return res;
          });
          const err = await rejection(make());

          expect(err.message).to.include(
            'redirect target is hidden by the platform'
          );
          expect(err.message).to.include("setRedirectPolicy('platform')");
        });

        if (client === 'fetch') {
          it("'platform' passes a relative endpoint to fetch unresolved", async () => {
            answer(ok);
            const handler = new HttpHandler('/rpc', client);
            handler.setCustomHeaders({ 'X-Api-Key': 'K' });
            handler.setRedirectPolicy('platform');

            await handler.processCall(mockRequest);

            expect(fetchStub.callCount).to.equal(1);
            expect(fetchStub.getCall(0).args[0]).to.equal('/rpc');
          });
        }

        it('bounds the whole redirect chain by one timeout', async () => {
          let calls = 0;
          fetchStub.callsFake((input: any, init?: RequestInit) => {
            calls++;
            if (calls === 1) {
              return new Promise(resolve => {
                setTimeout(() => resolve(redirect(307, '/rpc2')), 100);
              });
            }
            const signal: AbortSignal | undefined =
              init?.signal ?? input?.signal;
            return new Promise((_resolve, reject) => {
              signal?.addEventListener('abort', () =>
                reject(new DOMException('aborted', 'AbortError'))
              );
            });
          });
          const handler = make();
          handler.setRequestTimeout(150);

          const started = Date.now();
          const err = await rejection(handler);

          expect(err.message).to.match(/timed? ?out|abort/i);
          expect(calls).to.equal(2);
          // Per-hop timeouts would end near 250 ms.
          expect(Date.now() - started).to.be.lessThan(220);
        });
      });
    }
  });

  describe('error redaction', () => {
    const rejection = async (handler: HttpHandler) => {
      try {
        await handler.processCall(mockRequest);
      } catch (err) {
        return err as Error;
      }
      return undefined;
    };

    /** Every text an error reporter could print, from the error and each cause. */
    const textsOf = (err: Error) => {
      const texts = [JSON.stringify(err), String(err), err.message];
      for (let cause: any = err.cause; cause; cause = cause.cause) {
        for (const key of ['config', 'request', 'response', 'headers']) {
          expect(cause).to.not.have.property(key);
        }
        texts.push(JSON.stringify(cause), String(cause), cause.message);
      }
      return texts;
    };

    const causesOf = (err: Error) => {
      const causes: any[] = [];
      for (let cause: any = err.cause; cause; cause = cause.cause) {
        causes.push(cause);
      }
      return causes;
    };

    for (const client of ['axios', 'fetch'] as const) {
      describe(client, () => {
        const echoes = [
          new TypeError('fetch failed for https://n/rpc?apikey=SECRET'),
          new TypeError('Headers.append: "Bearer TOKEN/1" is an invalid value'),
          new Error('bad header Bearer%20TOKEN%2F1'),
          new TypeError('fetch failed', {
            cause: Object.assign(
              new Error('connect ECONNREFUSED n?apikey=SECRET'),
              { code: 'ECONNREFUSED', config: { headers: { a: 'TOKEN' } } }
            )
          })
        ];

        for (const echo of echoes) {
          it(`redacts secrets echoed in "${echo.message}"`, async () => {
            fetchStub.rejects(echo);
            const handler = new HttpHandler(
              'https://n/rpc?apikey=SECRET',
              client
            );
            handler.setCustomHeaders({ Authorization: 'Bearer TOKEN/1' });

            const thrown = await rejection(handler);
            expect(thrown).to.be.instanceOf(Error);
            expect(thrown!.message).to.match(/^failed to send http request/);
            const texts = textsOf(thrown!);
            expect(texts.join('\n')).to.include('[redacted]');
            for (const text of texts) {
              expect(text).to.not.include('SECRET');
              expect(text).to.not.include('TOKEN');
            }
          });
        }

        it('redacts the credentials of the endpoint URL', async () => {
          fetchStub.callsFake(async (input: any, init?: RequestInit) => {
            new Request(input, init);
            return new Response(JSON.stringify(mockRpcResponse));
          });
          const handler = new HttpHandler(
            'https://us%40er:S%40CRET@n/rpc',
            client
          );

          const thrown = await rejection(handler);
          // axios moves URL credentials into a header, so only fetch rejects.
          if (client === 'fetch') expect(thrown).to.be.instanceOf(Error);
          for (const text of thrown ? textsOf(thrown) : []) {
            for (const secret of ['S%40CRET', 'S@CRET', 'us%40er', 'us@er']) {
              expect(text).to.not.include(secret);
            }
          }
        });

        it('redacts an endpoint that does not parse', async () => {
          fetchStub.callsFake(async (input: any, init?: RequestInit) => {
            new Request(input, init);
            return new Response(JSON.stringify(mockRpcResponse));
          });
          const handler = new HttpHandler(
            'http://[bad/rpc?apikey=SECRET',
            client
          );

          const thrown = await rejection(handler);
          expect(thrown).to.be.instanceOf(Error);
          for (const text of textsOf(thrown!)) {
            expect(text).to.not.include('SECRET');
          }
        });

        it('keeps the reason of a network failure in the cause chain', async () => {
          fetchStub.rejects(
            new TypeError('fetch failed', {
              cause: Object.assign(
                new Error('connect ECONNREFUSED 127.0.0.1:59999'),
                { code: 'ECONNREFUSED' }
              )
            })
          );
          const thrown = await rejection(new HttpHandler(endpoint, client));

          textsOf(thrown!);
          const reason = causesOf(thrown!).find(c => c.code === 'ECONNREFUSED');
          expect(reason?.message).to.include('ECONNREFUSED 127.0.0.1:59999');
        });

        it('leaves short, non-secret header and query values in the message', async () => {
          fetchStub.rejects(
            new TypeError('fetch failed', {
              cause: new Error('connect ECONNREFUSED 127.0.0.1:7777')
            })
          );
          const handler = new HttpHandler(
            'https://n/rpc?network=0&apikey=SECRET',
            client
          );
          handler.setCustomHeaders({ 'X-Client-Version': '1' });

          const thrown = await rejection(handler);
          const texts = textsOf(thrown!).join('\n');
          expect(texts).to.include('127.0.0.1:7777');
          expect(texts).to.not.include('SECRET');
        });

        it('redacts short credentials whatever their length', async () => {
          fetchStub.rejects(
            new TypeError('fetch failed for u1:pw2 key=k3 tok=t4', {
              cause: new Error('connect ECONNREFUSED u1:pw2 k3 t4')
            })
          );
          const handler = new HttpHandler(
            'https://u1:pw2@n/rpc?api_key=k3',
            client
          );
          handler.setCustomHeaders({ 'X-Auth-Token': 't4' });

          const thrown = await rejection(handler);
          for (const text of textsOf(thrown!)) {
            for (const secret of ['u1', 'pw2', 'k3', 't4']) {
              expect(text).to.not.include(secret);
            }
          }
        });

        it('keeps the stack and network fields of the original failure, redacted', async () => {
          const reason = Object.assign(
            new Error('connect ECONNREFUSED n?apikey=SECRET'),
            {
              code: 'ECONNREFUSED',
              errno: -61,
              syscall: 'connect',
              address: '127.0.0.1',
              port: 7777
            }
          );
          reason.stack =
            'Error: connect ECONNREFUSED n?apikey=SECRET\n    at TCPConnectWrap.afterConnect (node:net:1:1)';
          fetchStub.rejects(new TypeError('fetch failed', { cause: reason }));
          const handler = new HttpHandler(
            'https://n/rpc?apikey=SECRET',
            client
          );

          const thrown = await rejection(handler);
          const copy = causesOf(thrown!).find(c => c.code === 'ECONNREFUSED');
          expect(copy).to.include({
            errno: -61,
            syscall: 'connect',
            address: '127.0.0.1',
            port: 7777
          });
          expect(copy.stack).to.include('TCPConnectWrap.afterConnect');
          expect(copy.stack).to.not.include('SECRET');
        });

        it('caps a cyclic cause chain', async () => {
          const loop: Error = new TypeError('fetch failed');
          (loop as any).cause = loop;
          fetchStub.rejects(loop);
          const thrown = await rejection(new HttpHandler(endpoint, client));

          expect(causesOf(thrown!).length).to.be.within(1, 10);
        });
      });
    }
  });
});
