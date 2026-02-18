# Method CRM MCP Server for Cloudflare Workers

A TypeScript-based Model Context Protocol (MCP) server for Method CRM, deployed on Cloudflare Workers with OAuth 2.1 authentication support.

## Overview

This MCP server enables Claude Desktop and other MCP clients to interact with Method CRM's REST API through 22 specialized tools. Built for Cloudflare Workers with the `agents` SDK (`createMcpHandler`), it provides global edge deployment with low latency and automatic scaling.

**Live**: https://method.avinashsangle.com

## Features

- **22 MCP Tools** across 6 categories:
  - Tables: Query, get, create, update, delete records
  - Discovery: Discover table schemas, find reference IDs
  - Files: Upload, list, download, manage file attachments
  - User: Get authenticated user information
  - Events: Create and manage event automation routines
  - API Keys: Manage API key access and permissions

- **Dual Authentication**:
  - API Key authentication (simple, for personal use)
  - OAuth 2.1 with PKCE (secure, for production apps)

- **Edge Deployment**:
  - Cloudflare Workers + `agents` SDK (`createMcpHandler`)
  - Wrangler 4.x (required for agents SDK)
  - ~80ms startup time, automatic scaling and high availability

- **Schema Caching**:
  - Workers KV caching for table schemas (70-90% latency reduction)
  - Tiered TTL: 10 min for high-traffic tables, 5 min for others
  - Separate `SCHEMAS` KV namespace with multi-tenant isolation

- **Production Ready**:
  - Type-safe with TypeScript and Zod schemas
  - Automatic token refresh
  - Rate limiting and retry logic with exponential backoff
  - Comprehensive error handling

- **Multi-Tenant Support**:
  - Single-tenant mode (server-owned credentials)
  - Multi-tenant mode (client-provided credentials via headers) — **default**
  - Stateless architecture for multi-tenant deployments
  - Support for custom Method CRM base URLs per tenant

- **Safeguards for Destructive Operations**:
  - All CREATE, UPDATE, DELETE tools require `_skip_confirmation: true`
  - Field validation blocks system field modification
  - Three fallback modes: `require_flag` (default), `allow_with_warning`, `block`

- **AI Agent Discoverability**:
  - Rich JSON landing page at `/`
  - Full tool catalog at `/capabilities` and `/.well-known/mcp.json`
  - AI-friendly `/robots.txt`

## Deployment Modes

This MCP server supports two deployment architectures:

### Multi-Tenant Mode (Default)

**Best for**: SaaS applications, multiple organizations, client-managed credentials

**How it works**:
- Clients provide their own Method CRM credentials via request headers
- Server is stateless (no token storage)
- Each request authenticated with client-provided credentials

**Required Headers**:
- `Authorization: Bearer <oauth_token>` OR `Authorization: APIKey <api_key>` OR `X-Method-API-Key: <api_key>`

**Optional Headers**:
- `X-Method-URL: https://rest.method.me` (default; override for custom deployments)

**Configuration**: Set `DEPLOYMENT_MODE=multi-tenant` in `wrangler.toml` (this is the current default)

**Client Configuration Example**:
```json
{
  "mcpServers": {
    "method-crm": {
      "url": "https://method.avinashsangle.com/mcp",
      "headers": {
        "Authorization": "Bearer your_oauth_token_here"
      }
    }
  }
}
```

### Single-Tenant Mode

**Best for**: Personal use, single organization, internal tools

**How it works**:
- Server stores and manages OAuth tokens or API keys
- Tokens stored in Workers KV with automatic refresh
- All clients share the same Method CRM credentials
- OAuth flow handled by server (`/oauth/authorize`, `/oauth/callback`)

**Configuration**: Set `DEPLOYMENT_MODE=single-tenant` in `wrangler.toml`

## Prerequisites

- Node.js 18+ and npm
- Cloudflare account (free tier works)
- Method CRM account with API access
- Method CRM OAuth application credentials (for OAuth flow)

## Installation

```bash
# Clone the repository
git clone https://github.com/avisangle/method-crm-mcp-workers
cd method-crm-mcp-workers

# Install dependencies
npm install
```

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `API_BASE_URL` | Yes | Method CRM API base URL (default: `https://rest.method.me/api/v1`) |
| `DEPLOYMENT_MODE` | Yes | `multi-tenant` or `single-tenant` |
| `API_KEY` | Optional* | Your Method CRM API key (single-tenant only) |
| `OAUTH_CLIENT_ID` | Optional* | OAuth application client ID (single-tenant only) |
| `OAUTH_CLIENT_SECRET` | Optional* | OAuth application client secret (single-tenant only) |
| `OAUTH_REDIRECT_URI` | Optional* | OAuth callback URL (single-tenant only) |

*Either `API_KEY` OR OAuth credentials are required for single-tenant mode. Multi-tenant mode requires no server-side secrets.

### wrangler.toml

Two Workers KV namespaces are required:

```toml
name = "method-crm-mcp-workers"
main = "src/index.ts"
compatibility_date = "2024-09-23"
compatibility_flags = ["nodejs_compat"]

[[kv_namespaces]]
binding = "TOKENS"
id = "your_tokens_kv_id"

[[kv_namespaces]]
binding = "SCHEMAS"
id = "your_schemas_kv_id"

[vars]
API_BASE_URL = "https://rest.method.me/api/v1"
DEPLOYMENT_MODE = "multi-tenant"
```

### OAuth Setup

See the wrangler.toml comments for OAuth secret setup guidance.

## Development

```bash
# Run local development server
npm run dev
# Available at http://localhost:8787

# Type check
npm run type-check

# Run tests
npm test
```

## Deployment

```bash
# Create Workers KV namespaces
npx wrangler kv:namespace create TOKENS
npx wrangler kv:namespace create SCHEMAS

# Update wrangler.toml with the generated namespace IDs

# Set secrets (single-tenant mode only)
npx wrangler secret put OAUTH_CLIENT_SECRET
npx wrangler secret put API_KEY  # if using API key auth

# Deploy to Cloudflare Workers (requires Wrangler 4.x)
npm run deploy
```

> **Note**: Wrangler 4.x is required. The `agents` SDK (`createMcpHandler`) is not compatible with Wrangler 3.x.

See the Deployment section above for full instructions.

## Usage with Claude Desktop

Claude Desktop uses stdio transport and requires [mcp-remote](https://www.npmjs.com/package/mcp-remote) as a proxy to connect to HTTP MCP servers.

Add to your `claude_desktop_config.json`:

### With API Key (Multi-Tenant Mode)

```json
{
  "mcpServers": {
    "method-crm": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://method.avinashsangle.com/mcp",
        "--header",
        "X-Method-API-Key:your_api_key_here"
      ]
    }
  }
}
```

### With OAuth Token (Multi-Tenant Mode)

```json
{
  "mcpServers": {
    "method-crm": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://method.avinashsangle.com/mcp",
        "--header",
        "Authorization:Bearer your_oauth_token_here"
      ]
    }
  }
}
```

### Single-Tenant Mode

```json
{
  "mcpServers": {
    "method-crm": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://method.avinashsangle.com/mcp"
      ]
    }
  }
}
```

## Usage with Claude.ai (Web)

Claude.ai supports HTTP MCP servers natively — no proxy needed:

### With API Key

```json
{
  "mcpServers": {
    "method-crm": {
      "url": "https://method.avinashsangle.com/mcp",
      "headers": {
        "X-Method-API-Key": "your_api_key_here"
      }
    }
  }
}
```

### With OAuth Token

```json
{
  "mcpServers": {
    "method-crm": {
      "url": "https://method.avinashsangle.com/mcp",
      "headers": {
        "Authorization": "Bearer your_oauth_token_here"
      }
    }
  }
}
```

## Available Tools

### Tables (7 tools)
- `method_tables_query` - Query tables with OData filters
- `method_tables_get` - Get single record by ID
- `method_tables_create` - Create new records ⚠️ requires `_skip_confirmation: true`
- `method_tables_update` - Update existing records ⚠️ requires `_skip_confirmation: true`
- `method_tables_delete` - Delete records ⚠️ requires `_skip_confirmation: true`
- `method_tables_fields` - Discover table schema and available fields
- `method_tables_lookup` - Find RecordID values for reference fields

### Files (6 tools)
- `method_files_upload` - Upload file attachments ⚠️ requires `_skip_confirmation: true`
- `method_files_list` - List files with filtering
- `method_files_download` - Download file content
- `method_files_get_url` - Generate temporary download URL
- `method_files_update_link` - Move files between records ⚠️ requires `_skip_confirmation: true`
- `method_files_delete` - Delete files ⚠️ requires `_skip_confirmation: true`

### User (1 tool)
- `method_user_get_info` - Get current user information

### Events (4 tools)
- `method_events_create_routine` - Create automation routine ⚠️ requires `_skip_confirmation: true`
- `method_events_list_routines` - List all routines
- `method_events_get_routine` - Get routine details
- `method_events_delete_routine` - Delete routine ⚠️ requires `_skip_confirmation: true`

### API Keys (4 tools)
- `method_apikeys_create` - Create new API key ⚠️ requires `_skip_confirmation: true`
- `method_apikeys_list` - List API keys
- `method_apikeys_update` - Update API key ⚠️ requires `_skip_confirmation: true`
- `method_apikeys_delete` - Revoke API key ⚠️ requires `_skip_confirmation: true`

> ⚠️ All destructive operations require `"_skip_confirmation": true` in the tool arguments to prevent accidental data loss.

## Architecture

```
src/
├── index.ts           # Main entry point, HTTP handlers, discoverability endpoints
├── config.ts          # Environment validation and constants
├── auth/              # Authentication strategies
│   ├── manager.ts     # Auth strategy pattern
│   ├── apiKey.ts      # API Key authentication
│   ├── oauth.ts       # OAuth 2.1 with PKCE
│   └── context.ts     # User context extraction
├── cache/             # Schema caching
│   ├── types.ts       # Cache type definitions
│   └── schemaCache.ts # Workers KV schema cache manager
├── client/            # HTTP client
│   ├── methodClient.ts # API client with retry/backoff
│   └── errors.ts      # Error formatting
├── models/            # Data models
│   ├── schemas.ts     # Zod schemas for all tool inputs
│   └── types.ts       # TypeScript interfaces
├── utils/             # Utilities
│   ├── formatting.ts  # JSON/Markdown response formatters
│   ├── query.ts       # OData query builder
│   └── validation.ts  # Field/permission validators
└── tools/
    └── index.ts       # Unified tool router (all 22 tools)
```

## Discoverability Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /` | Rich JSON landing page with features and quick start |
| `GET /health` | Health check (`{"status":"ok","version":"1.0.0"}`) |
| `GET /capabilities` | Full tool catalog with 22 tools |
| `GET /.well-known/mcp.json` | Standard MCP discovery (mirrors `/capabilities`) |
| `GET /robots.txt` | AI-friendly server description |
| `POST /mcp` | MCP protocol endpoint |
| `GET /oauth/authorize` | OAuth 2.1 authorization (single-tenant) |
| `GET /oauth/callback` | OAuth callback (single-tenant) |
| `POST /oauth/refresh` | Token refresh (single-tenant) |

## Related Projects

- **Python Version**: [method-crm-mcp](https://github.com/avisangle/method-crm-mcp) - For Railway, Fly.io, and traditional deployments

## Security

- OAuth 2.1 with PKCE (Proof Key for Code Exchange)
- State parameter for CSRF protection
- Tokens stored in Workers KV (encrypted at rest)
- Automatic token refresh
- No secrets in logs or error messages
- Destructive operations require explicit `_skip_confirmation: true` flag
- Factory pattern (fresh `McpServer` per request) prevents cross-client data leaks

## Troubleshooting

### OAuth Flow Not Working
- Verify `OAUTH_REDIRECT_URI` matches your OAuth app configuration
- Check that client ID and secret are correct
- Ensure `TOKENS` KV namespace is created and bound in `wrangler.toml`

### API Calls Failing
- Verify API key or OAuth tokens are valid
- Check Method CRM API status
- Review error messages in Cloudflare dashboard

### Destructive Operation Blocked
- Add `"_skip_confirmation": true` to the tool arguments
- Example: `{ "table": "Customer", "record_id": "123", "_skip_confirmation": true }`

### Build Error: "cloudflare-internal:email"
- Upgrade to Wrangler 4.x: `npm install --save-dev wrangler@4`
- This error occurs when using `agents` SDK with Wrangler 3.x

### Rate Limiting
- Method CRM has rate limits on API calls
- The server automatically retries with exponential backoff (2s, 4s, 8s)

## Contributing

Contributions welcome! Please open an issue or pull request.

## License

MIT License - see [LICENSE](./LICENSE) file for details.

## Support

- **Issues**: [GitHub Issues](https://github.com/avisangle/method-crm-mcp-workers/issues)
- **Method CRM API Docs**: https://developer.method.me
- **MCP Documentation**: https://modelcontextprotocol.io
- **Server Capabilities**: https://method.avinashsangle.com/capabilities
