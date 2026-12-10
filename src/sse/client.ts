import { ErrorEvent, EventSource } from 'eventsource';
import { Result, Ok, Err } from 'ts-results';

import { EventName, RawEvent } from './event';
import { EventParser } from './event_parser';

const RECONNECT_DELAY_MS = 3000;
const MAX_EVENT_ID = 0xffffffff;

const describeThrown = (value: unknown): string => {
  try {
    const message = (value as { message?: unknown } | null)?.message;
    return typeof message === 'string' ? message : String(value);
  } catch {
    return 'unprintable value';
  }
};

/**
 * Type definition for an event handler function.
 *
 * @param result - A RawEvent instance representing the event.
 */
export type EventHandlerFn = (result: RawEvent) => void;

/**
 * Error reported through `SseClient.start`'s `onError`: either the event stream
 * failed, or an event handler threw (then `cause` holds the thrown value).
 */
export class SseError extends Error {
  /**
   * HTTP status code, when the failure came from an HTTP response (e.g. 401 or
   * 403). Undefined for transport-level failures and handler errors.
   */
  public readonly code?: number;

  /**
   * The underlying value, when the error wraps one (e.g. what a handler threw).
   */
  public readonly cause?: unknown;

  constructor(message?: string, code?: number, options?: { cause?: unknown }) {
    super(
      message ??
        (code
          ? `Event stream failed with status ${code}`
          : 'Event stream failed')
    );
    this.name = 'SseError';
    this.code = code;
    if (options && 'cause' in options) this.cause = options.cause;

    // Downlevelled `extends Error` returns a fresh Error from `Error.call`,
    // leaving this instance on `Error.prototype`.
    Object.setPrototypeOf(this, SseError.prototype);
  }

  /**
   * Type guard for `SseError`.
   *
   * Prefer it to `instanceof`: two copies of the SDK in one dependency tree
   * have two distinct `SseError` constructors, and `instanceof` fails between
   * them.
   */
  static isSseError(error: unknown): error is SseError {
    return error instanceof Error && error.name === 'SseError';
  }
}

/**
 * Interface representing an event subscription.
 */
export interface EventSubscription {
  /**
   * The name of the event to subscribe to.
   */
  eventName: EventName;
  /**
   * The event handler function to invoke when the event occurs.
   */
  eventHandlerFn: EventHandlerFn;
}

/**
 * Client for managing Server-Sent Events (SSE) connections.
 */
export class SseClient {
  private subscribedTo: EventSubscription[] = [];
  private eventSource?: EventSource;
  private parser: EventParser;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private onError?: (error: SseError) => void;
  private lastSeenId?: number;
  private resumeId?: number;

  /**
   * Creates an instance of SseClient.
   *
   * @param eventStreamUrl - The URL of the event stream.
   */
  constructor(private eventStreamUrl: string) {
    this.parser = new EventParser();
  }

  /**
   * Subscribes to a specified event.
   *
   * @param eventName - The name of the event to subscribe to.
   * @param eventHandlerFn - The function to handle the event when it occurs.
   * @returns A Result indicating success (Ok(true)) or failure (Err with an error message).
   */
  public subscribe(
    eventName: EventName,
    eventHandlerFn: EventHandlerFn
  ): Result<boolean, string> {
    if (this.subscribedTo.some(e => e.eventName === eventName)) {
      return Err('Already subscribed to this event');
    }
    this.subscribedTo.push({ eventName, eventHandlerFn });
    return Ok(true);
  }

  /**
   * Unsubscribes from a specified event.
   *
   * @param eventName - The name of the event to unsubscribe from.
   * @returns A Result indicating success (Ok(true)) or failure (Err with an error message).
   */
  public unsubscribe(eventName: EventName): Result<boolean, string> {
    if (!this.subscribedTo.some(e => e.eventName === eventName)) {
      return Err('Cannot find provided subscription');
    }
    this.subscribedTo = this.subscribedTo.filter(
      e => e.eventName !== eventName
    );
    return Ok(true);
  }

  /**
   * Processes incoming messages from the event source and dispatches them to the appropriate handlers.
   *
   * @param event - The message event containing the event data.
   */
  private runEventsLoop(
    event: MessageEvent<string>,
    source: EventSource
  ): void {
    for (const sub of this.subscribedTo) {
      // A handler may have stopped or restarted the client mid-dispatch.
      if (!this.isCurrent(source)) return;
      if (!this.parser.shouldHandleEvent(event.data, sub.eventName)) continue;
      try {
        sub.eventHandlerFn(
          this.parser.parseEvent(event.data, event.type, event.lastEventId)
        );
      } catch (error) {
        this.report(
          new SseError(
            `Event handler for ${sub.eventName} threw: ${describeThrown(
              error
            )}`,
            undefined,
            { cause: error }
          )
        );
      }
    }
    if (this.isCurrent(source)) this.recordEventId(event.lastEventId);
  }

  private isCurrent(source: EventSource): boolean {
    return (
      source === this.eventSource && source.readyState !== EventSource.CLOSED
    );
  }

  // `eventsource` arms its own reconnect timer right after `onerror` returns and
  // only `close()` clears it, so close again once that timer exists.
  private closeStream(source: EventSource): void {
    source.close();
    queueMicrotask(() => source.close());
  }

  // The node's event id is a u32 that wraps, so the latest id, not the
  // highest, is where to resume.
  private recordEventId(lastEventId: string): void {
    if (!/^\d+$/.test(lastEventId)) return;
    const id = Number(lastEventId);
    if (id <= MAX_EVENT_ID) this.lastSeenId = id;
  }

  // Runs inside `eventsource`'s own fetch chain, which either swallows a throw
  // or leaks it as a rejection, so nothing may escape from here.
  private report(error: SseError): void {
    try {
      if (this.onError) {
        this.onError(error);
        return;
      }
      console.error(
        `[SseClient] event stream error${
          error.code === undefined ? '' : ` (status ${error.code})`
        }: ${error.message}`
      );
    } catch (callbackError) {
      console.error(
        '[SseClient] error callback threw while reporting:',
        error,
        callbackError
      );
    }
  }

  /**
   * Starts the SSE connection. Calling it again replaces the current stream.
   * After a transport error the client reconnects on its own, resuming from
   * the last event it saw; HTTP errors are reported and not retried.
   *
   * @param eventId - (Optional) The event ID to start streaming from.
   * @param onError - (Optional) Invoked when the stream or an event handler
   *   fails, with the HTTP status attached when the failure was an HTTP one.
   *   When omitted, the error is logged. Throwing from the callback never
   *   reaches the caller of `start`.
   */
  public start(eventId?: number, onError?: (error: SseError) => void): void {
    const id =
      typeof eventId === 'string' && /^\d+$/.test(eventId)
        ? Number(eventId)
        : eventId;
    if (id !== undefined && !(Number.isSafeInteger(id) && id >= 0)) {
      throw new Error(
        `eventId must be a non-negative safe integer, got ${eventId}`
      );
    }
    this.stop();
    this.onError = onError;
    this.resumeId = id;
    this.lastSeenId = undefined;
    this.connect();
  }

  private connect(): void {
    const base = this.eventStreamUrl.split('#')[0];
    const separator = base.includes('?') ? '&' : '?';
    const startFrom =
      this.lastSeenId !== undefined
        ? (this.lastSeenId + 1) % (MAX_EVENT_ID + 1)
        : this.resumeId;
    let requestUrl = `${base}${separator}`;
    if (startFrom !== undefined) {
      requestUrl += `start_from=${startFrom}`;
    }
    const source = new EventSource(requestUrl);
    this.eventSource = source;

    source.onmessage = e => {
      if (this.isCurrent(source)) this.runEventsLoop(e, source);
    };
    // Close and schedule before reporting, so an `onError` that calls
    // `start()` or `stop()` cancels the timer just set.
    source.onerror = (event: ErrorEvent) => {
      // A replaced stream can fail after `close()`. Not `isCurrent`: the
      // current stream's terminal error arrives already CLOSED.
      if (source !== this.eventSource) return;
      const error = new SseError(event.message, event.code);
      if (this.isCurrent(source)) {
        this.closeStream(source);
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(
          () => this.connect(),
          RECONNECT_DELAY_MS
        );
      }
      this.report(error);
    };
  }

  /**
   * Stops the SSE connection and cancels any pending reconnect.
   */
  public stop(): void {
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    if (this.eventSource) {
      this.closeStream(this.eventSource);
    }
  }
}
