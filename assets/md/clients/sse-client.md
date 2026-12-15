# SseClient

The `SseClient` connects to a Casper node's event stream (port 9999) and delivers real-time blockchain events.

## Import

```ts
import { SseClient, EventName } from 'casper-js-sdk';
```

## Usage

```ts
const sseClient = new SseClient('http://<Node Address>:9999/events');

sseClient.subscribe(EventName.TransactionProcessedEventType, (raw) => {
  const event = raw.parseAsTransactionProcessedEvent();
  if (event.err) return;
  console.log('Processed:', event.val.transactionProcessed.hash);
});

sseClient.start();
```

## Constructor

```ts
new SseClient(url: string)
```

### Parameters

#### url

* **Type:** `string`

The SSE endpoint URL. Typically `http://<node>:9999/events`.

## Methods

### subscribe

```ts
sseClient.subscribe(
  eventName: EventName,
  handler: (raw: RawEvent) => void
): Result<boolean, string>
```

Registers a handler for the given event type. Returns `Err` if already subscribed.

### unsubscribe

```ts
sseClient.unsubscribe(eventName: EventName): Result<boolean, string>
```

Removes the handler for the given event type.

### start

```ts
sseClient.start(eventId?: number, onError?: (error: SseError) => void): void
```

Opens the EventSource connection and begins streaming. Call after all `subscribe()` calls. Calling it again replaces the open stream.

Pass `eventId` to resume the stream from a specific event ID.

After a transport error the client reconnects every 3 seconds, resuming after the last event it received. HTTP errors are not retried: call `start()` again. `onError` receives stream failures (`code` holds the HTTP status) and errors thrown by event handlers (`cause` holds the thrown value); without it they are logged.

### stop

```ts
sseClient.stop(): void
```

Closes the EventSource connection, stops streaming and cancels any pending reconnect.

## Available Events

| Event | Description |
|---|---|
| [`BlockAdded`](/casper-js-sdk/sse/block-added) | New block finalized |
| [`TransactionProcessed`](/casper-js-sdk/sse/transaction-processed) | Transaction execution result |
| [`TransactionAccepted`](/casper-js-sdk/sse/transaction-accepted) | Transaction accepted to mempool |
| [`TransactionExpired`](/casper-js-sdk/sse/transaction-expired) | Transaction expired before processing |
| [`DeployProcessed`](/casper-js-sdk/sse/deploy-processed) | Legacy deploy execution result |
| [`FinalitySignature`](/casper-js-sdk/sse/finality-signature) | Validator finality signature |
| [`Fault`](/casper-js-sdk/sse/fault) | Validator equivocation |
| [`Step`](/casper-js-sdk/sse/step) | End-of-era auction step |
