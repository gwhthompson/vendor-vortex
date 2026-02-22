# Authorization

MCP uses **OAuth 2.1** for HTTP transports. stdio transports rely on OS-level process security and don't use OAuth.

Spec: https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization

## Discovery Chain

When a client receives a `401 Unauthorized` from an MCP server, it follows this discovery chain:

### 1. Protected Resource Metadata

Client fetches `/.well-known/oauth-protected-resource` from the MCP server to discover:

```jsonc
{
  "resource": "https://mcp.example.com",
  "authorization_servers": ["https://auth.example.com"],
  "scopes_supported": ["mcp:read", "mcp:write"]
}
```

### 2. Authorization Server Discovery

Client fetches `/.well-known/oauth-authorization-server` from the authorization server:

```jsonc
{
  "issuer": "https://auth.example.com",
  "authorization_endpoint": "https://auth.example.com/authorize",
  "token_endpoint": "https://auth.example.com/token",
  "registration_endpoint": "https://auth.example.com/register",
  "scopes_supported": ["mcp:read", "mcp:write"],
  "response_types_supported": ["code"],
  "code_challenge_methods_supported": ["S256"]
}
```

### 3. Dynamic Client Registration

If the client isn't pre-registered, it registers dynamically:

```jsonc
// POST /register
{
  "client_name": "Claude Desktop",
  "redirect_uris": ["http://localhost:8080/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "token_endpoint_auth_method": "none",
  "client_uri": "https://claude.ai/.well-known/client-metadata.json"
}
```

### 4. PKCE Authorization Flow

```
Client                          Auth Server
  │                                  │
  │  GET /authorize                  │
  │  ?code_challenge=...             │
  │  &code_challenge_method=S256     │
  │  &scope=mcp:read+mcp:write      │
  │  &redirect_uri=...              │
  │────────────────────────────────►│
  │                                  │
  │  User authenticates & consents   │
  │                                  │
  │  302 redirect_uri?code=...       │
  │◄────────────────────────────────│
  │                                  │
  │  POST /token                     │
  │  code=...&code_verifier=...      │
  │────────────────────────────────►│
  │                                  │
  │  { access_token, refresh_token } │
  │◄────────────────────────────────│
```

**PKCE is mandatory** in OAuth 2.1. Always use `S256` method (SHA-256 hash of the code verifier).

### 5. Token Usage

Include the access token in subsequent MCP requests:

```
POST /mcp
Authorization: Bearer <access_token>
Mcp-Session-Id: <session-id>
Content-Type: application/json
```

## Client ID Metadata Documents (New in 2025-11-25)

The **recommended** way for clients to establish identity. Instead of relying solely on dynamic registration, clients publish a metadata document at a well-known URL:

```
https://claude.ai/.well-known/client-metadata.json
```

```jsonc
{
  "client_id": "https://claude.ai/.well-known/client-metadata.json",
  "client_name": "Claude",
  "client_uri": "https://claude.ai",
  "redirect_uris": ["https://claude.ai/oauth/callback"],
  "grant_types": ["authorization_code", "refresh_token"],
  "token_endpoint_auth_method": "none",
  "logo_uri": "https://claude.ai/logo.svg"
}
```

The authorization server can fetch this document to verify the client's identity. The `client_id` IS the URL of the metadata document.

**Benefits**: No pre-registration required. The auth server can verify client identity by fetching the metadata URL. Prevents client impersonation if the auth server validates the URL's origin.

## Incremental Scope Consent (New in 2025-11-25)

Servers can request additional scopes after initial authorization:

1. Server returns `401` with `WWW-Authenticate: Bearer scope="mcp:admin"` for an operation requiring elevated permissions
2. Client initiates a new authorization flow requesting the additional scope
3. User consents to the new scope
4. Client retries the request with the new token

This allows servers to start with minimal permissions and request more as needed, rather than asking for all scopes upfront.

## Cross-Reference: Skybridge OAuth

The `mcp-app-builder` skill's `oauth.md` covers Skybridge-specific OAuth implementation:
- How to configure OAuth providers in Skybridge
- The `oauth.md` reference covers redirect URIs, token storage, and provider setup
- This reference covers the underlying MCP OAuth protocol

## Security Notes

- **Never pass tokens through to third-party APIs** without explicit user consent (confused deputy attack)
- **Validate redirect URIs** strictly — exact match, no wildcards
- **Store tokens securely** — never in localStorage for web widgets; the host manages token lifecycle
- **Short-lived access tokens** with refresh tokens — don't issue long-lived tokens
- **Scope minimization** — request only the scopes you need, use incremental consent for elevated permissions
