# Protocol Fundamentals

MCP specification revision: **2025-11-25**

## Architecture

MCP uses a three-tier architecture:

```
Host (Claude, VS Code, etc.)
  └─ Client (1:1 with server, manages session)
       └─ Server (exposes tools, resources, prompts)
```

- **Host**: The AI application. Creates and manages multiple client instances. Controls permissions and security policies. Routes between clients.
- **Client**: Protocol-level entity. Maintains a stateful session with exactly one server. Handles capability negotiation, message routing, and subscription management.
- **Server**: Exposes capabilities (tools, resources, prompts) to the client. Runs in a separate process or over HTTP.

A host can connect to multiple servers simultaneously (each via its own client). Servers are isolated from each other — they cannot communicate directly.

Architecture overview: https://modelcontextprotocol.io/docs/learn/architecture

## Lifecycle

Every MCP connection follows three phases:

### 1. Initialization

The client sends `initialize` with its capabilities and protocol version. The server responds with its capabilities. The client confirms with `notifications/initialized`.

```jsonc
// Client → Server
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {
      "sampling": {},        // Client can handle sampling requests
      "elicitation": {},     // Client can handle elicitation requests
      "roots": { "listChanged": true }
    },
    "clientInfo": {
      "name": "claude-desktop",
      "version": "1.0.0"
    }
  }
}

// Server → Client
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2025-11-25",
    "capabilities": {
      "tools": { "listChanged": true },
      "resources": { "subscribe": true, "listChanged": true }
    },
    "serverInfo": {
      "name": "my-mcp-server",
      "version": "0.1.0"
    }
  }
}

// Client → Server
{ "jsonrpc": "2.0", "method": "notifications/initialized" }
```

**Version negotiation**: The server MUST respond with a `protocolVersion` it supports. If it cannot support the client's requested version, it should respond with the closest version it supports and the client decides whether to proceed.

### 2. Operation

Normal request/response and notification exchange. Either side can send requests (if the other side advertised the capability) and notifications.

### 3. Shutdown

Either side can terminate: `close()` on the transport, or the client sends a disconnect signal. For HTTP transports, the client sends `DELETE` to the session endpoint. Servers should clean up resources. There is no explicit shutdown handshake — the transport closing is the signal.

Lifecycle spec: https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle

## Extensions Framework

MCP supports vendor-prefixed extensions for capabilities beyond the core spec:

- **Naming**: `{vendor-prefix}/{extension-name}` (e.g., `anthropic/citations`)
- **Negotiation**: Extensions are declared in `capabilities.extensions` during initialization
- **Graceful degradation**: Servers MUST function without any extensions. Extensions enhance but never gate core functionality.
- **Discovery**: Clients and servers discover extension support through the init handshake

Extensions overview: https://modelcontextprotocol.io/docs/extensions/overview

## JSON-RPC 2.0 Message Types

All MCP communication uses JSON-RPC 2.0:

| Type | Has `id`? | Has `method`? | Direction |
|------|-----------|--------------|-----------|
| **Request** | Yes | Yes | Either direction |
| **Response** | Yes (matches request) | No | Reply to request |
| **Notification** | No | Yes | Either direction |

Requests expect a response. Notifications are fire-and-forget.

## Standard Error Codes

### JSON-RPC Standard Errors

| Code | Name | Meaning |
|------|------|---------|
| `-32700` | Parse error | Invalid JSON |
| `-32600` | Invalid request | Not a valid JSON-RPC request |
| `-32601` | Method not found | Method does not exist |
| `-32602` | Invalid params | Invalid method parameters |
| `-32603` | Internal error | Server internal error |

### MCP-Specific Errors

| Code | Name | Meaning |
|------|------|---------|
| `-32001` | Request cancelled | Client cancelled the request |
| `-32002` | Content too large | Response exceeds limits |
| `-32042` | Request timeout | Operation timed out |

## Client Features

### Sampling

Servers can request the client to perform LLM completions via `sampling/createMessage`. The client controls which model is used and may modify the request. Sampling parameters include `modelPreferences` (hints by model name, cost/speed/intelligence priorities), `includeContext` (`"none"` | `"thisServer"` | `"allServers"`), `maxTokens`, `temperature`, `stopSequences`, and optionally `tools` + `toolChoice` (`{ mode: "none" | "required" | "auto" }`).

**Security**: The host SHOULD show the user what the server is requesting before sending to the LLM. The server has no direct model access — the client mediates everything.

### Elicitation

Servers can request structured user input via `elicitation/create`. Two modes:

- **Form mode**: Server provides a JSON Schema with `PrimitiveSchemaDefinition` types: `string` (with `format: "uri" | "email" | "date" | "date-time"`, `minLength`/`maxLength`), `number`/`integer` (with `minimum`/`maximum`), `boolean`, and enum variants (`oneOf: [{const, title}]` for titled options, `enum: string[]` for simple options). Supports single-select and multi-select (`type: "array"` with `items.anyOf`).
- **URL mode** (new in 2025-11-25): Server provides a URL for complex interactions (e.g., OAuth consent pages).

The user can accept, reject, or dismiss the elicitation.

### Roots

Clients can expose filesystem roots (`roots/list`) to inform servers about available workspace directories. Servers should respect root boundaries but roots are informational, not enforced.

## Progress and Cancellation

### Progress Reporting

Any request can include a `_meta.progressToken`. The receiver sends `notifications/progress` with:
- `progressToken`: Matches the request
- `progress`: Current progress value
- `total`: Optional total value (omit if unknown)
- `message`: Optional human-readable status

### Cancellation

Either side can cancel an in-flight request with `notifications/cancelled` containing the request `id` and an optional `reason`. The other side SHOULD stop work and return an error response with code `-32001`.

Lifecycle spec: https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle
