# Transport & Connection

MCP defines two standard transports. The transport is the communication layer — it carries JSON-RPC messages between client and server.

Spec: https://modelcontextprotocol.io/specification/2025-11-25/basic/transports

## stdio vs Streamable HTTP

| Aspect | stdio | Streamable HTTP |
|--------|-------|-----------------|
| **Use case** | Local tools, CLI integrations | Remote servers, web deployments |
| **Connection** | stdin/stdout pipes | HTTP POST + optional SSE |
| **Auth** | Process-level (OS) | OAuth 2.1, API keys |
| **Multiple clients** | No (1:1 process) | Yes (session-based) |
| **Resumability** | No | Yes (with Last-Event-Id) |
| **Firewall-friendly** | N/A (local) | Yes (standard HTTP) |
| **When to use** | Desktop apps, IDE extensions, local dev | Production servers, cloud deployment, multi-user |

For MCP Apps deployed to Alpic or tunneled via cloudflared, you'll use **Streamable HTTP**.

## Streamable HTTP Setup

The standard pattern with Express and `StreamableHTTPServerTransport`:

```typescript
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

const app = express();
app.use(express.json());

// Map of active sessions
const sessions = new Map<string, StreamableHTTPServerTransport>();

app.post("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;

  if (sessionId && sessions.has(sessionId)) {
    // Existing session — route to its transport
    const transport = sessions.get(sessionId)!;
    await transport.handleRequest(req, res);
  } else if (!sessionId) {
    // New session — create transport and server
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => crypto.randomUUID() });
    const server = new McpServer({ name: "my-server", version: "1.0.0" });

    // Register tools, resources, etc. on server...

    transport.onclose = () => {
      const sid = transport.sessionId;
      if (sid) sessions.delete(sid);
    };

    await server.connect(transport);
    if (transport.sessionId) sessions.set(transport.sessionId, transport);
    await transport.handleRequest(req, res);
  } else {
    // Invalid session ID
    res.status(404).json({ error: "Session not found" });
  }
});

// SSE endpoint for server-initiated messages
app.get("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string;
  const transport = sessions.get(sessionId);
  if (transport) {
    await transport.handleRequest(req, res);
  } else {
    res.status(404).json({ error: "Session not found" });
  }
});

// Session cleanup
app.delete("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string;
  const transport = sessions.get(sessionId);
  if (transport) {
    await transport.close();
    sessions.delete(sessionId);
    res.status(200).end();
  } else {
    res.status(404).json({ error: "Session not found" });
  }
});

app.listen(3000);
```

## Session Management

### Mcp-Session-Id Lifecycle

1. Client sends initial `POST /mcp` without `Mcp-Session-Id`
2. Server creates a session and returns `Mcp-Session-Id` header in the response
3. Client includes this header in all subsequent requests
4. Session ends when client sends `DELETE /mcp` or the transport closes

### Resumability

For long-lived connections, the Streamable HTTP transport supports SSE resumability:

- The server assigns event IDs to SSE messages
- If the connection drops, the client reconnects with `Last-Event-Id` header
- The server replays missed events from that point

This is handled automatically by `StreamableHTTPServerTransport` when `resumable: true` is configured.

## CORS

For browser-based clients (including MCP Apps in iframes), the server must handle CORS:

**Required headers:**
```
Access-Control-Allow-Origin: <specific origin>  // Not * for credentialed requests
Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type, Mcp-Session-Id, Last-Event-Id
Access-Control-Expose-Headers: Mcp-Session-Id
```

**Invalid Origin**: Return `403 Forbidden` if the `Origin` header doesn't match allowed origins.

**Protocol version header**: Clients may send `Mcp-Protocol-Version: 2025-11-25` — ensure it's in `Access-Control-Allow-Headers`.

## cloudflared Tunneling

For testing with Claude before deploying to production:

```bash
# Start your MCP server locally
skybridge dev  # or node server.js, etc.

# In another terminal, create a tunnel
cloudflared tunnel --url http://localhost:3000
```

cloudflared gives you a public `https://*.trycloudflare.com` URL. Add this as a custom MCP server in Claude's settings to test your app against the real Claude host.

**Note**: cloudflared tunnels are ephemeral (new URL each time). For persistent URLs, set up a named tunnel with `cloudflared tunnel create`.
