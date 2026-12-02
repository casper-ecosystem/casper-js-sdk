import { expect } from 'vitest';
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
    const okBody = JSON.stringify(mockRpcResponse);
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

    it('has a 30 000 ms timeout and a 64 MiB cap by default', () => {
      const handler = new HttpHandler(endpoint) as any;
      expect(handler.requestTimeout).to.equal(30000);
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

    it('fetch: rejects on Content-Length over the cap without reading the body', async () => {
      const response = new Response(okBody, {
        status: 200,
        headers: { 'content-length': '11' }
      });
      const textSpy = sinon.spy(response, 'text');
      const jsonSpy = sinon.spy(response, 'json');
      fetchStub.resolves(response);
      const handler = new HttpHandler(endpoint, 'fetch');
      handler.setMaxResponseSize(10);

      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected a size error');
      } catch (err) {
        expect((err as Error).message).to.include('exceeds');
        expect((err as Error).message).to.include('10');
      }
      expect(textSpy.called).to.be.false;
      expect(jsonSpy.called).to.be.false;
    });

    it('fetch: falls back to text() when the response has no body stream', async () => {
      const make = (text: string) => {
        const r = new Response(text, { status: 200 });
        Object.defineProperty(r, 'body', { value: null });
        return r;
      };
      const handler = new HttpHandler(endpoint, 'fetch');
      handler.setMaxResponseSize(10);

      fetchStub.resolves(make('{"id":"1"}'));
      expect(await handler.processCall(mockRequest)).to.deep.equal({
        id: '1'
      });

      // 10 characters, 12 UTF-8 bytes
      fetchStub.resolves(make('{"a":"éé"}'));
      try {
        await handler.processCall(mockRequest);
        expect.fail('Expected a size error');
      } catch (err) {
        expect((err as Error).message).to.include('exceeds');
        expect((err as Error).message).to.include('10');
      }
    });

    for (const setter of ['setRequestTimeout', 'setMaxResponseSize'] as const) {
      it(`${setter} rejects non-positive-integer input`, () => {
        const handler = new HttpHandler(endpoint);
        for (const bad of [0, -1, NaN, 1.5, Infinity]) {
          expect(() => handler[setter](bad)).to.throw(RangeError);
        }
        expect(() => handler[setter](1)).to.not.throw();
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

    const answer = (...responses: Array<() => Response>) => {
      let i = 0;
      fetchStub.callsFake(async () =>
        responses[Math.min(i++, responses.length - 1)]()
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
      });
    }
  });

  describe('error redaction', () => {
    for (const client of ['axios', 'fetch'] as const) {
      it(`${client}: a network error carries no secrets or request config`, async () => {
        fetchStub.rejects(new TypeError('fetch failed'));
        const handler = new HttpHandler('https://n/rpc?apikey=SECRET', client);
        handler.setCustomHeaders({ Authorization: 'TOKEN' });

        let thrown: Error | undefined;
        try {
          await handler.processCall(mockRequest);
        } catch (err) {
          thrown = err as Error;
        }
        expect(thrown).to.be.instanceOf(Error);
        expect(thrown!.message).to.match(/^failed to send http request/);

        const texts = [JSON.stringify(thrown), String(thrown), thrown!.message];
        for (let cause: any = thrown!.cause; cause; cause = cause.cause) {
          expect(cause).to.not.have.property('config');
          texts.push(JSON.stringify(cause), String(cause), cause.message);
        }
        for (const text of texts) {
          expect(text).to.not.include('SECRET');
          expect(text).to.not.include('TOKEN');
        }
      });
    }
  });
});
