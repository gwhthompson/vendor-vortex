# Tasks & Async Operations

**Status: Experimental** (introduced in spec 2025-11-25)

Tasks are durable state machines for operations that outlive a single request-response cycle. They enable long-running, asynchronous workflows where the server needs time to complete work and the client can check back for results.

Spec: https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/tasks

## When to Use Tasks

- Operations that take more than a few seconds (report generation, data processing)
- Workflows that require external events (human approval, webhook callbacks)
- Multi-step processes where intermediate state matters
- Operations the user might want to cancel mid-execution

## Two-Phase Response

When a tool supports tasks and the operation will be async:

1. **Phase 1**: Tool returns `CreateTaskResult` immediately with a task ID and initial state
2. **Phase 2**: Client polls `tasks/result` to get the actual result when ready

```typescript
// Phase 1: Tool call returns immediately
{
  "task": {
    "taskId": "task-abc-123",
    "status": "working",
    "statusMessage": "Generating quarterly report...",
    "createdAt": "2026-02-20T19:00:00Z",
    "lastUpdatedAt": "2026-02-20T19:00:00Z",
    "ttl": 3600000,
    "pollInterval": 5000
  }
}

// Phase 2: Client polls for result
// Request: { method: "tasks/result", params: { taskId: "task-abc-123" } }
// Response (still working):
{
  "task": {
    "taskId": "task-abc-123",
    "status": "working",
    "statusMessage": "Processing page 3 of 10...",
    "createdAt": "2026-02-20T19:00:00Z",
    "lastUpdatedAt": "2026-02-20T19:00:05Z",
    "ttl": 3600000,
    "pollInterval": 5000
  }
}

// Response (complete):
{
  "task": {
    "taskId": "task-abc-123",
    "status": "completed",
    "createdAt": "2026-02-20T19:00:00Z",
    "lastUpdatedAt": "2026-02-20T19:00:12Z"
  },
  "content": [
    { "type": "text", "text": "Quarterly report generated successfully" }
  ],
  "structuredContent": { "reportUrl": "https://..." }
}
```

## Task Lifecycle States

```
                    ┌──────────────┐
                    │   working    │ ←── Initial state
                    └──────┬───────┘
                           │
              ┌────────────┼────────────┐
              │            │            │
              ▼            ▼            ▼
     ┌────────────┐ ┌───────────┐ ┌──────────┐
     │ completed  │ │  failed   │ │cancelled │
     └────────────┘ └───────────┘ └──────────┘
              ▲
              │
     ┌────────────────┐
     │input_required  │ ←── Needs user action
     └────────────────┘
```

| Status | Meaning |
|--------|---------|
| `working` | Task is actively being processed |
| `input_required` | Task is paused, waiting for user input (via elicitation) |
| `completed` | Task finished successfully — result available |
| `failed` | Task encountered an unrecoverable error |
| `cancelled` | Task was cancelled by the client |

## Capability Negotiation

Tasks require negotiation at two levels:

### Server-Level

The server declares task support in its capabilities:

```jsonc
{
  "capabilities": {
    "tasks": {}  // Server supports the task protocol
  }
}
```

### Tool-Level

Individual tools declare task support:

```typescript
{
  name: "generate-report",
  execution: {
    taskSupport: "optional"  // "forbidden" (default) | "optional" | "required"
  }
}
```

## Polling

Clients check task status via `tasks/result`:

```jsonc
{
  "method": "tasks/result",
  "params": {
    "taskId": "task-abc-123"
  }
}
```

The server responds with the current task state. If the task is still `working`, the client polls again after the `pollInterval` (milliseconds) hint provided by the server.

**Progress updates**: The server can send `notifications/progress` with the task's progress token, giving real-time feedback between polls. The server can also push `notifications/tasks/status` to proactively notify the client of status changes.

## Task Management Methods

| Method | Direction | Purpose |
|--------|-----------|---------|
| `tasks/get` | Client → Server | Get task state without result payload |
| `tasks/result` | Client → Server | Get completed task's result |
| `tasks/list` | Client → Server | Paginated list of all tasks |
| `tasks/cancel` | Client → Server | Cancel a running task |
| `notifications/tasks/status` | Server → Client | Push status change notification (optional) |

## TTL and Cleanup

Tasks have a time-to-live (`ttl`, in milliseconds). After a task completes (or fails/is cancelled), the server retains its result for the TTL period, after which the task ID becomes invalid.

The server sets the TTL based on its resource constraints. Clients should retrieve results promptly. The `ttl` and `pollInterval` fields in the task object guide client behavior.

## Related Tasks

Tasks can reference related tasks via metadata:

```jsonc
{
  "task": {
    "taskId": "task-step-2",
    "status": "working",
    "_meta": {
      "io.modelcontextprotocol/related-task": { "taskId": "task-step-1" }
    }
  }
}
```

This enables multi-step workflows where tasks form a dependency chain.

## Security Considerations

- **Task IDs should be unguessable** (use UUIDs or cryptographic random strings)
- **Scope task access** to the session that created them — don't allow cross-session task access
- **TTL prevents resource exhaustion** — always set reasonable TTLs
- **Cancellation should be prompt** — don't leave resources allocated after cancellation
