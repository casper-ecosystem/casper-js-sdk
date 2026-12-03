import { ErrorEvent, EventSource } from 'eventsource';
import { Result, Ok, Err } from 'ts-results';

import { EventName, RawEvent } from './event';
import { EventParser } from './event_parser';

/**
 * Type definition for an event handler function.
 *
 * @param result - A RawEvent instance representing the event.
 */
export type EventHandlerFn = (result: RawEvent) => void;

/**
 * Error raised when the event stream itself fails.
 */
export class SseError extends Error {
  /**
   * HTTP status code, when the failure came from an HTTP response (e.g. 401 or
   * 403). Undefined for transport-level failures.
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
  private runEventsLoop(event: MessageEvent<string>): void {
    this.subscribedTo.forEach(sub => {
      if (!this.parser.shouldHandleEvent(event.data, sub.eventName)) return;
      try {
        sub.eventHandlerFn(
          this.parser.parseEvent(event.data, event.type, event.lastEventId)
        );
      } catch (error) {
        this.report(
          new SseError(
            `Event handler for ${sub.eventName} threw: ${
              (error as Error)?.message ?? error
            }`,
            undefined,
            { cause: error }
          )
        );
      }
    });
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
      console.error('[SseClient] error callback threw:', callbackError);
    }
  }

  /**
   * Starts the SSE connection. Calling it again replaces the current stream.
   *
   * @param eventId - (Optional) The event ID to start streaming from.
   * @param onError - (Optional) Invoked when the stream or an event handler
   *   fails, with the HTTP status attached when the failure was an HTTP one.
   *   When omitted, the error is logged and the stream is left to reconnect.
   *   Throwing from the callback never reaches the caller of `start`.
   */
  public start(eventId?: number, onError?: (error: SseError) => void): void {
    this.stop();
    this.onError = onError;
    const separator = this.eventStreamUrl.includes('?') ? '&' : '?';
    let requestUrl = `${this.eventStreamUrl}${separator}`;
    if (eventId !== undefined) {
      requestUrl += `start_from=${eventId}`;
    }
    this.eventSource = new EventSource(requestUrl);

    this.eventSource.onmessage = e => this.runEventsLoop(e);
    this.eventSource.onerror = (event: ErrorEvent) => {
      // The stream reports an `ErrorEvent`, not an `Error`: no stack, no
      // readable message, and the HTTP status sitting on `.code`.
      this.report(new SseError(event.message, event.code));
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
      this.eventSource.close();
    }
  }
}
