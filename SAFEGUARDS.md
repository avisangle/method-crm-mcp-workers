# Safeguards Documentation

This document describes the confirmation and validation safeguards implemented for destructive MCP tools.

## Overview

All CREATE, UPDATE, and DELETE operations (12 tools total) require explicit confirmation via the `_skip_confirmation` flag to prevent accidental data loss, quota exhaustion, runaway automation, and privilege escalation.

**Note**: This implementation uses a simple flag-based approach. For full MCP elicitation protocol support, see the [MCP Elicitation Specification](https://modelcontextprotocol.io/specification/draft/client/elicitation).

## Affected Tools

### Table Operations (3)
- `method_tables_create` - Create new records
- `method_tables_update` - Update existing records
- `method_tables_delete` - Delete records permanently

### File Operations (3)
- `method_files_upload` - Upload files (consumes storage quota)
- `method_files_update_link` - Update file links
- `method_files_delete` - Delete files permanently

### Event Automation (2)
- `method_events_create_routine` - Create automation routines
- `method_events_delete_routine` - Delete automation routines

### API Key Management (4)
- `method_apikeys_create` - Create new API keys
- `method_apikeys_update` - Update API key permissions
- `method_apikeys_delete` - Revoke API keys permanently

## How It Works

### Flag-Based Confirmation

All destructive operations require the `_skip_confirmation: true` flag to execute:

**Example**:
```javascript
{
  "name": "method_tables_delete",
  "arguments": {
    "table": "Customer",
    "record_id": "12345",
    "_skip_confirmation": true  // Required for non-elicitation clients
  }
}
```

**Confirmation Modes** (configured in `src/config.ts`):

1. **`require_flag`** (DEFAULT) - Requires `_skip_confirmation: true` flag
   - Safest option - operation blocked unless flag explicitly set
   - Returns clear error message with usage example

2. **`allow_with_warning`** - Executes with warning logged
   - Less safe, logs warning but proceeds without flag

3. **`block`** - Blocks operation entirely
   - Most conservative, no way to bypass (even with flag if STRICT_MODE enabled)

## Validation Rules

### Table Fields (CREATE/UPDATE)
- ✅ Blocks modification of system fields:
  - `RecordID`, `CreatedDate`, `CreatedBy`
  - `ModifiedDate`, `ModifiedBy`, `Version`, `IsDeleted`
- ❌ Does not validate against table schema (requires API context)

### API Key Permissions (CREATE/UPDATE)
- ✅ Whitelists valid permissions: `read`, `write`, `delete`, `admin`
- ❌ Rejects invalid permission strings

### Event Routine Actions (CREATE)
- ✅ Whitelists valid action types: `webhook`, `email`, `sms`, `notification`, `automation`
- ❌ Rejects invalid action types

## Configuration

### Environment Variables
No new environment variables required. Safeguards are always active.

### Runtime Configuration (`src/config.ts`)

```typescript
export const CONFIG = {
  // Confirmation mode
  FALLBACK_MODE: 'require_flag' as 'require_flag' | 'allow_with_warning' | 'block',

  // Strict mode - ignores _skip_confirmation flag and always blocks (for maximum safety)
  STRICT_MODE: false,
} as const;
```

## MCP Annotations

All 12 destructive tools include MCP annotations to signal behavior to clients:

```typescript
{
  name: 'method_tables_delete',
  description: '...',
  inputSchema: {...},
  annotations: {
    destructiveHint: true,     // Signals destructive operation
    readOnlyHint: false,
    idempotentHint: false,
    openWorldHint: false
  }
}
```

Read-only tools like `method_tables_query` have `readOnlyHint: true` for contrast.

## Server Capabilities

The server declares tool support in its capabilities:

```typescript
const server = new McpServer(
  { name: 'method-crm-mcp', version: '1.0.0' },
  {
    capabilities: {
      tools: {}  // Basic tool support only
    }
  }
);
```

**Note**: Server does NOT advertise elicitation capability as the current implementation uses a simpler flag-based approach.

## Security Features

1. **Explicit Confirmation**: All destructive operations require explicit `_skip_confirmation` flag
2. **Tool Annotations**: All destructive tools marked with `destructiveHint: true` per MCP spec
3. **Field Validation**: Blocks modification of system fields (RecordID, CreatedDate, etc.)
4. **Permission Whitelisting**: API key permissions validated against whitelist
5. **Action Validation**: Event routine action types validated against whitelist
6. **Configurable Modes**: Three confirmation modes (require_flag, allow_with_warning, block)

## Limitations

1. **No Interactive Confirmation**: Uses flag-based approach instead of MCP elicitation
   - No native confirmation dialogs in clients
   - User must manually add `_skip_confirmation: true` flag
   - Less convenient than interactive confirmation

2. **Not MCP Elicitation Compliant**: Current implementation does not follow MCP elicitation spec
   - For spec-compliant implementation, see: https://modelcontextprotocol.io/specification/draft/client/elicitation
   - Would require bidirectional JSON-RPC requests and tool pause/resume capability

3. **Manual Safety Check**: Relies on user awareness and explicit action
   - User must understand operation is destructive
   - No automatic prompting or dialog
   - Tool annotations (`destructiveHint: true`) help clients identify risky operations

4. **Stateless Per-Request**: No state maintained between requests
   - Each request is independent
   - No confirmation history or audit trail

## Testing

### Manual Testing Checklist

- [ ] DELETE operation shows confirmation dialog
- [ ] User confirms → operation executes
- [ ] User denies → operation canceled
- [ ] Token expires after 5 minutes
- [ ] System fields blocked in CREATE/UPDATE
- [ ] Invalid permissions blocked in API key operations
- [ ] Invalid action types blocked in event routines
- [ ] `_skip_confirmation` flag bypasses confirmation (when allowed)
- [ ] Non-elicitation client requires `_skip_confirmation` flag

### Test with Different Clients

- [ ] Claude Desktop (elicitation supported)
- [ ] amp CLI (elicitation supported)
- [ ] Custom/legacy MCP client (elicitation NOT supported)

## Troubleshooting

### "Invalid or expired confirmation token"
**Cause**: Token expired (>5 minutes) or already used
**Solution**: Re-initiate the operation to get a new token

### "This operation requires confirmation but your client doesn't support elicitation"
**Cause**: Client doesn't advertise elicitation capability
**Solution**: Add `_skip_confirmation: true` to tool parameters OR upgrade to elicitation-capable client

### "Strict mode enabled - confirmation required"
**Cause**: `CONFIG.STRICT_MODE = true` in config
**Solution**: Disable strict mode OR remove `_skip_confirmation` flag and use proper confirmation flow

### "Cannot modify system field: RecordID"
**Cause**: Attempting to modify protected system field
**Solution**: Remove system fields from `fields` parameter

## Future Enhancements

Potential improvements (not currently implemented):

1. **Persistent Token Storage**: Use Workers KV for cross-instance persistence
2. **Audit Logging**: Log all destructive operations (requires user opt-in)
3. **Schema Validation**: Validate fields against table schema (requires API client context)
4. **Batch Confirmation**: Single confirmation for multiple operations
5. **Dry Run Mode**: Preview changes before confirmation
6. **Undo Support**: Implement soft deletes with recovery window

## References

- MCP Specification: https://spec.modelcontextprotocol.io/
- MCP Elicitation Protocol: https://spec.modelcontextprotocol.io/specification/server/utilities/elicitation/
- Claude Desktop: https://claude.ai/download
- amp CLI: https://github.com/modelcontextprotocol/amp
