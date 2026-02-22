# Tool Design

Tools are the primary way servers expose executable functionality to the LLM. Each tool is a function the LLM can invoke with structured parameters and receive structured results.

Spec: https://modelcontextprotocol.io/specification/2025-11-25/server/tools

## Tool Definition Schema

```typescript
interface Tool {
  name: string;           // 1-128 chars: [a-zA-Z0-9_\-./]
  title?: string;         // Human-readable display name
  description?: string;   // Detailed description for the LLM
  icons?: Icon[];          // PNG, JPEG, SVG, or WebP with optional sizing/theme (new in 2025-11-25)
  inputSchema: {          // JSON Schema 2020-12 for parameters
    type: "object";
    properties?: Record<string, JSONSchema>;
    required?: string[];
  };
  outputSchema?: JSONSchema;   // Expected output structure (optional)
  annotations?: ToolAnnotations;
  execution?: {
    taskSupport?: "forbidden" | "optional" | "required";  // Default: "forbidden"
  };
}
```

## Annotations

Annotations are **hints** that help the host decide how to present and handle tool calls. They do not enforce behavior — the server must still validate inputs and handle errors.

| Annotation | Type | Default | Meaning | Example |
|-----------|------|---------|---------|---------|
| `readOnlyHint` | boolean | `false` | Tool does not modify state | Search, list, get operations |
| `destructiveHint` | boolean | `true` | Tool may irreversibly modify state | Delete, drop, overwrite operations |
| `idempotentHint` | boolean | `false` | Repeated calls with same args have same effect | PUT-style updates, upserts |
| `openWorldHint` | boolean | `true` | Tool interacts with external entities | API calls, web requests |

**Annotation combinations for common patterns:**

| Pattern | readOnly | destructive | idempotent | openWorld |
|---------|----------|-------------|------------|-----------|
| Database SELECT | `true` | `false` | `true` | `false` |
| REST GET (external) | `true` | `false` | `true` | `true` |
| Create record | `false` | `false` | `false` | `false` |
| Update record (PUT) | `false` | `false` | `true` | `false` |
| Delete record | `false` | `true` | `true` | `false` |
| Send email | `false` | `true` | `false` | `true` |

## Tool Naming

- **Length**: 1-128 characters
- **Allowed characters**: `a-z`, `A-Z`, `0-9`, `_`, `-`, `.`, `/`
- **Best practices**: Use descriptive, verb-noun names (`search-tasks`, `create-user`, `get-report`)
- **Namespacing**: Use `/` for logical grouping (`tasks/list`, `tasks/create`)

## Input Schema Best Practices

Use **JSON Schema 2020-12** (updated from Draft 7 in 2025-11-25):

- Always set `type: "object"` at the top level
- Use `description` on each property to guide the LLM
- Use `required` to mark mandatory parameters
- Use `enum` for constrained choices
- Keep schemas focused — one tool per action, not mega-tools with mode switches

```typescript
inputSchema: {
  type: "object",
  properties: {
    query: {
      type: "string",
      description: "Search query to find tasks by title or description"
    },
    status: {
      type: "string",
      enum: ["pending", "in_progress", "done"],
      description: "Filter by task status"
    },
    limit: {
      type: "integer",
      description: "Maximum number of results (default: 10)",
      minimum: 1,
      maximum: 100
    }
  },
  required: ["query"]
}
```

## `structuredContent` + `content` Backward Compatibility

Tools SHOULD return both `structuredContent` and `content` for maximum compatibility:

```typescript
return {
  structuredContent: {
    // Structured data for capable clients
    tasks: [{ id: "1", title: "Fix bug", status: "done" }]
  },
  content: [
    // Text fallback for basic clients
    { type: "text", text: "1 task found: 'Fix bug' (done)" }
  ]
};
```

If `outputSchema` is defined, `structuredContent` MUST validate against it. The `content` array is always optional but strongly recommended.

## Error Handling

Two types of errors in MCP:

### Protocol Errors (JSON-RPC)
Transport or protocol failures. The server returns a JSON-RPC error response:
```jsonc
{ "jsonrpc": "2.0", "id": 1, "error": { "code": -32602, "message": "Invalid params" } }
```

### Tool Execution Errors
The tool ran but encountered an application-level error. Return a normal result with `isError: true`:
```typescript
return {
  content: [{ type: "text", text: "Task not found: ID 'abc' does not exist" }],
  isError: true
};
```

**Key distinction**: Protocol errors indicate something went wrong with the MCP communication. Tool errors indicate the tool executed but the operation failed (not found, permission denied, validation error). Always use `isError: true` for application-level failures.

## Content Types

Tool results can include multiple content types in the `content` array:

| Type | Field | Use for |
|------|-------|---------|
| `text` | `text: string` | Plain text responses |
| `image` | `data: string, mimeType: string` | Base64-encoded images |
| `audio` | `data: string, mimeType: string` | Base64-encoded audio |
| `resource_link` | `uri, name, mimeType, size?` | Link to a readable resource |
| `resource` | `resource: { uri, mimeType, text/blob }` | Embedded resource content (full data inline) |

## Task Support

Tools can declare support for async tasks (new in 2025-11-25):

```typescript
execution: {
  taskSupport: "optional"  // "forbidden" (default) | "optional" | "required"
}
```

When a tool supports tasks, it can return a `CreateTaskResult` instead of an immediate `CallToolResult`. See [tasks-and-async.md](tasks-and-async.md) for the full task lifecycle.
