# Resource Design

Resources are **URI-identified, read-only data** that servers expose to clients. Unlike tools (which are actions), resources are data the client can read at any time.

Spec: https://modelcontextprotocol.io/specification/2025-11-25/server/resources

## Static Resources vs Templates

### Static Resources

Fixed URIs known at registration time. Discovered via `resources/list`:

```typescript
{
  uri: "config://app/settings",
  name: "Application Settings",
  description: "Current app configuration",
  mimeType: "application/json"
}
```

### Resource Templates

Dynamic URIs using **RFC 6570** URI templates. Discovered via `resources/templates/list`:

```typescript
{
  uriTemplate: "users://{userId}/profile",
  name: "User Profile",
  description: "Profile data for a specific user",
  mimeType: "application/json"
}
```

Templates let clients construct URIs by filling in parameters. The server resolves the template and returns the resource content.

## Content Types

Resources return either text or binary content:

```typescript
// Text content
{
  contents: [{
    uri: "config://app/settings",
    mimeType: "application/json",
    text: '{"theme": "dark", "language": "en"}'
  }]
}

// Binary content
{
  contents: [{
    uri: "images://logo.png",
    mimeType: "image/png",
    blob: "iVBORw0KGgo..."  // Base64-encoded
  }]
}
```

## URI Schemes

MCP does not restrict URI schemes. Common patterns:

| Scheme | Use case | Example |
|--------|----------|---------|
| `https://` | Web resources | `https://api.example.com/data` |
| `file://` | Local files | `file:///home/user/doc.txt` |
| `git://` | Repository content | `git://repo/branch/file.ts` |
| `ui://` | MCP App UI bundles | `ui://widget-name` |
| Custom | Application-specific | `postgres://db/table`, `slack://channel` |

Servers define their own URI schemes. Clients should not assume any particular scheme.

## Annotations

Resource annotations provide metadata for clients:

```typescript
{
  uri: "docs://api/reference",
  name: "API Reference",
  annotations: {
    audience: ["user"],       // Who this is for: "user", "assistant", or both
    priority: 0.8,            // 0.0 (low) to 1.0 (high) importance hint
    lastModified: "2025-11-25T10:30:00Z"  // ISO 8601 timestamp
  }
}
```

- **`audience`**: Hints whether the resource is primarily for the human (`"user"`), the LLM (`"assistant"`), or both. Clients may use this to filter what to show.
- **`priority`**: Relative importance. Clients may use this to order resources or decide what to preload.
- **`lastModified`**: When the resource content last changed.

## Subscriptions

Clients can subscribe to resource changes:

1. Client sends `resources/subscribe` with a URI
2. Server sends `notifications/resources/updated` when the resource changes
3. Client re-reads the resource to get updated content
4. Client sends `resources/unsubscribe` to stop receiving updates

The server must declare `resources.subscribe` capability during initialization.

## MCP Apps Resource Pattern

For MCP Apps, the `ui://` scheme serves the bundled widget HTML:

```typescript
// Register the UI resource
server.resource(
  "widget-ui",
  "ui://my-widget",
  { mimeType: RESOURCE_MIME_TYPE },  // "application/vnd.anthropic.resource+html"
  async () => ({
    contents: [{
      uri: "ui://my-widget",
      mimeType: RESOURCE_MIME_TYPE,
      text: bundledHtml  // Single-file HTML from vite-plugin-singlefile
    }]
  })
);
```

The tool then references this resource:

```typescript
// In the tool's _meta
_meta: {
  ui: {
    resourceUri: "ui://my-widget"
  }
}
```

The host preloads `ui://` resources when the server connects, so widgets render instantly when tools are called.

In Skybridge, `registerWidget` handles both the resource registration and tool `_meta.ui.resourceUri` linking automatically.
