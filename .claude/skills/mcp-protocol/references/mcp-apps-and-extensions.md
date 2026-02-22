# MCP Apps & Extensions

## When to Use MCP Apps vs Plain Tools

| Scenario | Use Plain Tool | Use MCP App |
|----------|---------------|-------------|
| Return search results | Yes | No |
| Display an interactive form | No | Yes |
| Return structured data for LLM reasoning | Yes | Maybe (if also needs UI) |
| Show a chart or visualization | No | Yes |
| CRUD operations with rich UI | No | Yes |
| Simple text/data retrieval | Yes | No |
| Dashboard with real-time updates | No | Yes |

**Rule of thumb**: If the human needs to *see* or *interact with* something beyond plain text, use an MCP App. If the LLM just needs data, use a plain tool.

MCP Apps docs: https://modelcontextprotocol.io/docs/extensions/apps

## Tool + Resource Architecture

An MCP App consists of:

1. **Tool**: Declares `_meta.ui.resourceUri` pointing to a UI resource. When called, returns data for the widget.
2. **Resource**: A `ui://` URI containing the bundled single-file HTML application. Registered with `RESOURCE_MIME_TYPE` ("application/vnd.anthropic.resource+html").

The host preloads UI resources when the server connects. When a tool with `_meta.ui.resourceUri` is called, the host renders the corresponding UI in a sandboxed iframe and passes the tool result to it.

### Extension Negotiation

MCP Apps use the `anthropic/mcpApps` extension. During initialization:

```jsonc
// Server capabilities
{
  "extensions": {
    "anthropic/mcpApps": {}
  }
}
```

If the client doesn't support this extension, the server falls back to plain tool responses (using `content` text). Apps MUST degrade gracefully.

## `structuredContent` vs `content` vs `_meta`

This is the most important decision in MCP App design:

| Field | Who sees it | Size budget | Use for |
|-------|-------------|-------------|---------|
| `structuredContent` | Widget + LLM | Keep small (LLM context window) | Core data the LLM needs to reason about AND the widget needs to render |
| `content` | LLM only | Normal tool response | Text fallback describing the result for non-App hosts |
| `_meta` | Widget only | Can be large | Images, large datasets, binary data, UI configuration the LLM doesn't need |

**Decision guide:**

1. Start with `structuredContent` — put everything the widget needs to render its primary view
2. Ask: "Does the LLM need this to reason?" If no, move it to `_meta`
3. Always provide `content` as a text summary — this is the fallback for hosts that don't support MCP Apps

```typescript
return {
  structuredContent: {
    // Core data: widget renders this, LLM reasons about it
    tasks: [{ id: "1", title: "Review PR", status: "pending" }],
    totalCount: 42
  },
  content: [
    { type: "text", text: "Found 42 tasks. 1 pending: 'Review PR'" }
  ],
  _meta: {
    // Large data only the widget needs
    avatarUrls: { "user-1": "data:image/png;base64,..." },
    chartData: { /* ... */ }
  }
};
```

## Security Model

MCP Apps run in a **sandboxed iframe** with strict isolation:

- **No direct DOM access** to the host page
- **Communication via `postMessage`** only — the host relays tool results to the widget
- **Deny-by-default CSP**: The host applies a Content Security Policy. Servers must declare allowed domains via CSP configuration (see `mcp-app-builder`'s `csp.md` for Skybridge-specific implementation).
- **No ambient credentials**: The widget cannot access the host's cookies, localStorage, or session tokens
- **Resource isolation**: Each widget instance is isolated from other widgets

## Cross-Host Support

MCP Apps are supported by multiple hosts:

| Host | Status | Notes |
|------|--------|-------|
| Claude (claude.ai) | Supported | Primary target, full MCP Apps support |
| VS Code Insiders | Supported | Via MCP extension |
| Goose | Supported | Open-source AI assistant |
| Postman | Supported | API development platform |
| MCPJam | Supported | Community testing tool |

The `content` fallback ensures tools work in hosts that don't support MCP Apps.

## Display Modes

MCP App widgets can render in different modes:

- **Inline**: Embedded within the conversation flow. Default mode. Fixed height, full conversation width.
- **Fullscreen**: Takes over the entire viewport. Use for complex UIs (editors, dashboards).
- **PiP (Picture-in-Picture)**: Floating overlay. Use for persistent tools (timers, music players).

Widgets detect their display mode via `useDisplayMode()` (Skybridge hook) and adapt their layout accordingly.

## Testing

- **Skybridge devtools**: `skybridge dev` runs a local development server with hot reload and a built-in test harness at localhost:3000
- **cloudflared tunnel**: `cloudflared tunnel --url http://localhost:3000` exposes your local server for testing with Claude
- **Claude custom connectors**: Add your tunnel URL as a custom MCP server in Claude settings

## Connection to Skybridge

Skybridge's `registerWidget` is the high-level abstraction over the MCP Apps protocol:

- `registerWidget` = registers both a tool (with `_meta.ui.resourceUri`) and a resource (with `ui://` scheme and bundled HTML)
- `generateHelpers<AppType>()` creates type-safe client-side hooks that use postMessage under the hood
- `useWidgetState` manages optimistic state updates through the postMessage bridge

The `mcp-app-builder` skill covers Skybridge implementation details. This reference covers the underlying protocol.

Extensions overview: https://modelcontextprotocol.io/docs/extensions/overview
