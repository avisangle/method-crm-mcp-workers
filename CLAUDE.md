# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Local Development
```bash
npm run dev           # Start Wrangler dev server at http://localhost:8787
npm run build         # Compile TypeScript to JavaScript
npm run type-check    # Type check without emitting files
```

### Testing & Quality
```bash
npm test              # Run Vitest tests
npm run test:coverage # Run tests with coverage
npm run lint          # Lint TypeScript files
```

### Deployment
```bash
# First-time setup
npx wrangler kv:namespace create TOKENS
npx wrangler secret put OAUTH_CLIENT_SECRET
npx wrangler secret put API_KEY  # if using API key auth

# Deploy
npm run deploy
```

## Architecture Overview

### Dual Deployment Modes

This MCP server runs in **two distinct modes**:

1. **Cloudflare Workers (HTTP)** - Production mode via `fetch()` handler in `src/index.ts`
   - Endpoints: `/health`, `/oauth/*`, `/mcp`
   - Uses Workers KV for token storage
   - Handles HTTP requests directly

2. **CLI (stdio)** - Local development via `main()` function
   - Uses stdio transport from `@modelcontextprotocol/sdk`
   - Requires API_KEY authentication (OAuth not supported in CLI mode)
   - Entry point: `if (import.meta.url === 'file://${process.argv[1]}')`

### Authentication Strategy Pattern

The codebase uses a **strategy pattern** for authentication:

- **`AuthManager`** (`src/auth/manager.ts`) - Delegates to concrete strategies
- **`APIKeyAuth`** (`src/auth/apiKey.ts`) - Simple Bearer token auth
- **`OAuth2Auth`** (`src/auth/oauth.ts`) - OAuth 2.1 with PKCE flow

**Priority order**: If both are configured, OAuth takes precedence over API Key. The system tries OAuth tokens first, falls back to API Key if no tokens exist.

**User context extraction** (`src/auth/context.ts`):
- Extracts `userId` from session cookies or defaults to `"default_user"`
- Single-user mode for Workers KV storage

### OAuth 2.1 PKCE Flow

**Key components**:
- **State management**: 10-minute TTL in Workers KV (`pkce_state:{state}`)
- **Token storage**: Stored in Workers KV (`user_tokens:{userId}`)
- **Code verifier**: 64 characters, SHA-256 challenge
- **Refresh**: Automatic when token is within 5 minutes of expiry

**Endpoints** (all in `src/index.ts`):
1. `/oauth/authorize` - Generates PKCE params, redirects to Method CRM
2. `/oauth/callback` - Exchanges code for tokens, stores in KV
3. `/oauth/refresh` - Manual token refresh endpoint

### Unified Tool Router Architecture

**Critical design decision**: All 20 MCP tools are registered through a **single `setRequestHandler(CallToolRequestSchema)` call** in `src/tools/index.ts`.

**Why**: Multiple calls to `setRequestHandler()` with the same schema replace each other. The solution is one handler with a large switch/if-else chain by `toolName`.

**Tool categories** (defined in `registerAllTools()`):
- Tables (5 tools): CRUD operations with OData queries
- Files (6 tools): Upload (multipart/form-data), list, download, URL generation
- User (1 tool): Get current user info
- Events (4 tools): Automation routines (create, list, get, delete)
- API Keys (4 tools): Key management (requires admin role)

**Tool definitions** (`getAllToolDefinitions()`):
- Returns array of 20 tool schemas
- Used by `ListToolsRequestSchema` handler
- Input schemas match Zod validation schemas

### Schema-First Type Safety

**Pattern**: Define Zod schemas first, infer TypeScript types second.

```
models/schemas.ts    → Zod schemas (runtime validation)
        ↓ (z.infer)
models/types.ts      → TypeScript types (compile-time)
```

**All tool inputs are validated** through `schemas.XyzInputSchema.parse()` before processing.

### HTTP Client Layer

**`MethodAPIClient`** (`src/client/methodClient.ts`):
- Singleton pattern via `getClient()` and `resetClient()`
- Automatic retry with exponential backoff (2s, 4s, 8s)
- Automatic token refresh when 401 detected
- Methods: `get()`, `post()`, `patch()`, `delete()`

**Special case**: File upload bypasses the client to send multipart/form-data directly (see `method_files_upload` in `src/tools/index.ts`).

## TypeScript Conventions

### Path Aliases
- `@/*` maps to `src/*` (configured in `tsconfig.json`)
- However, imports in the codebase use **relative paths** (`../`, `./`) - do not use `@/` syntax

### Naming Patterns
- **Files/directories**: camelCase (`methodClient.ts`, `auth/`)
- **Classes/Types**: PascalCase with suffixes (`AuthManager`, `TableQueryInput`, `TableQueryInputSchema`)
- **Functions**: camelCase (`getConfig`, `buildQueryParams`)
- **Constants**: UPPER_SNAKE_CASE in CONFIG objects (`MAX_RETRIES`, `TOKEN_EXPIRY_BUFFER`)

### Import Style
```typescript
import { z } from 'zod';                    // Named imports
import type { Env } from './index';         // Type-only imports
import * as schemas from '../models/schemas'; // Namespace imports
```

### Configuration Pattern
Constants are grouped in `CONFIG` object in `src/config.ts` using `as const`:
```typescript
export const CONFIG = {
  OAUTH_SCOPES: ['openid', 'api', ...],
  MAX_RETRIES: 3,
  // ...
} as const;
```

## Critical Implementation Details

### Workers KV Keys
- PKCE state: `pkce_state:{state}` (10 min TTL)
- User tokens: `user_tokens:{userId}` (1 hour TTL)
- Session mapping: `session:{sessionId}` → `userId`

### Response Formatting
- All tools support `response_format: 'json' | 'markdown'`
- JSON uses `formatJsonResponse()` from `src/utils/formatting.ts`
- Markdown uses `formatMarkdownTable()` or `formatMarkdownKeyValue()`

### File Upload Constraints
- Max size: 50MB per file
- Storage quota: 10GB total
- Must link to table/record (required)
- Returns base64 content on download

### OData Query Building
- Use `buildQueryParams()` from `src/utils/query.ts`
- Supports: `$filter`, `$select`, `$orderby`, `$top`, `$skip`, `$expand`, `$apply`
- Aggregation uses `$apply` parameter (OData v4 extension)

## Common Patterns

### Adding a New Tool
1. Add Zod schema to `src/models/schemas.ts`
2. Add inferred type to `src/models/types.ts`
3. Add tool handler in `registerAllTools()` in `src/tools/index.ts`
4. Add tool definition in `getAllToolDefinitions()`
5. Use `schemas.XyzInputSchema.parse()` for validation
6. Return `{ content: [{ type: 'text', text: ... }] }` format

### Environment Validation
- All env vars validated with Zod in `getConfig()` (`src/config.ts`)
- Ensures at least one auth method (API_KEY or OAuth) is configured
- Throws descriptive errors on validation failure

### Error Handling
- Use `formatErrorResponse()` from `src/client/errors.ts`
- Return `{ content: [...], isError: true }` for tool errors
- HTTP client automatically retries on transient errors (429, 503, network)

## Testing Strategy

- **Unit tests**: Use Vitest (`npm test`)
- **Local testing**: Use `npm run dev` for Wrangler dev server
- **Production testing**: Deploy to Workers, test OAuth flow end-to-end

## Safeguards for Destructive Operations

**All 12 CREATE, UPDATE, and DELETE tools require user confirmation** to prevent accidental data loss.

### Confirmation Flow Pattern

```typescript
// Step 1: Validate inputs
const params = schemas.ToolInputSchema.parse(request.params.arguments);

// Step 2: Validate fields/permissions (if applicable)
const validation = validateTableFields(params.table, params.fields, 'create');
if (!validation.valid) {
  return { content: [{ type: 'text', text: formatErrorResponse(...) }], isError: true };
}

// Step 3: Handle confirmation
const confirmationMessage = `You are about to DELETE record ${params.record_id}...`;
const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
if (confirmationResponse) {
  return confirmationResponse; // Returns elicitation request or error
}

// Step 4: Execute operation (only reached if confirmed)
const result = await client.delete(`tables/${params.table}/${params.record_id}`);
```

### Helper Functions

- **`handleConfirmation(toolName, params, message)`** - Manages confirmation flow
  - Returns `null` if operation should proceed
  - Returns response object if blocked/requesting confirmation
  - Checks for `_confirmation_token` or `_skip_confirmation` in params

- **`validateTableFields(table, fields, operation)`** - Blocks system fields
  - System fields: `RecordID`, `CreatedDate`, `CreatedBy`, etc.

- **`validateAPIKeyPermissions(permissions)`** - Whitelists valid permissions
  - Valid: `read`, `write`, `delete`, `admin`

- **`validateEventRoutineActions(actions)`** - Whitelists valid action types
  - Valid: `webhook`, `email`, `sms`, `notification`, `automation`

### Client Capability Detection

Server detects elicitation support during MCP `initialize` handshake:

```typescript
server.server.setRequestHandler(InitializeRequestSchema, async (request) => {
  setClientCapabilities(request.params.capabilities || {});

  return {
    capabilities: {
      tools: {},
      experimental: { elicitation: true }
    }
  };
});
```

### Fallback for Non-Elicitation Clients

Clients without elicitation support must use `_skip_confirmation: true`:

```javascript
{
  "table": "Customer",
  "record_id": "123",
  "_skip_confirmation": true  // Required for legacy clients
}
```

**Configuration** (`src/config.ts`):
- `FALLBACK_MODE: 'require_flag'` - Requires `_skip_confirmation` flag (default)
- `FALLBACK_MODE: 'allow_with_warning'` - Execute with warning
- `FALLBACK_MODE: 'block'` - Block entirely
- `STRICT_MODE: false` - If true, ignore `_skip_confirmation` flag

See `SAFEGUARDS.md` for complete documentation.

## Key Files Reference

- `src/index.ts` - Main entry point, HTTP handlers, OAuth flow, MCP server setup
- `src/tools/index.ts` - Unified tool router with all 20 tools + confirmation logic
- `src/auth/manager.ts` - Strategy pattern for authentication
- `src/client/methodClient.ts` - HTTP client with retry logic
- `src/config.ts` - Environment validation and constants
- `src/models/schemas.ts` - Zod schemas for all inputs (with `_confirmation_token`/`_skip_confirmation`)
- `src/utils/confirmations.ts` - Confirmation token management and elicitation
- `src/utils/validation.ts` - Field and permission validation
- `wrangler.toml` - Cloudflare Workers configuration
- `SAFEGUARDS.md` - Comprehensive safeguards documentation
