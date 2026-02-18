/**
 * Method CRM MCP Server - Main Entry Point
 * Cloudflare Workers deployment with OAuth 2.1 support and SSE transport
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMcpHandler } from 'agents/mcp';

import { getConfig, CONFIG } from './config';
import { AuthManager } from './auth/manager';
import { APIKeyAuth } from './auth/apiKey';
import { OAuth2Auth, generateState, generateCodeVerifier, generateCodeChallenge, buildAuthorizationUrl, exchangeCodeForTokens, storePKCEState, retrievePKCEState, deletePKCEState, storeUserToken, getUserToken } from './auth/oauth';
import { HeaderAuth } from './auth/headerAuth';
import { MethodAPIClient, getClient, resetClient } from './client/methodClient';
import { extractUserContext, extractMultiTenantContext, storeSession, createAuthErrorResponse } from './auth/context';

// Unified tool router
import { registerAllTools, getAllToolDefinitions } from './tools/index';

// Environment interface
export interface Env {
  // Environment variables
  API_BASE_URL: string;
  API_KEY?: string;
  OAUTH_CLIENT_ID?: string;
  OAUTH_CLIENT_SECRET?: string;
  OAUTH_REDIRECT_URI?: string;
  OAUTH_AUTHORIZE_URL: string;
  OAUTH_TOKEN_URL: string;

  // Deployment configuration
  DEPLOYMENT_MODE?: 'single-tenant' | 'multi-tenant'; // Default: 'single-tenant'

  // Feature flags
  ENABLE_SCHEMA_CACHE?: boolean; // Default: true

  // Workers KV bindings
  TOKENS: KVNamespace;
  SCHEMAS: KVNamespace;
}

/**
 * Cloudflare Workers HTTP handler
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Health check endpoint
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ status: 'ok', version: '1.0.0' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // OAuth endpoints
    if (url.pathname === '/oauth/authorize') {
      try {
        // Generate PKCE parameters
        const state = generateState();
        const codeVerifier = generateCodeVerifier();
        const codeChallenge = await generateCodeChallenge(codeVerifier);

        // Store PKCE state in KV (10 min expiry)
        const pkceState = {
          code_verifier: codeVerifier,
          state,
          redirect_uri: env.OAUTH_REDIRECT_URI!,
          created_at: Date.now(),
        };
        await storePKCEState(env, state, pkceState);

        // Build authorization URL
        const authUrl = await buildAuthorizationUrl(env, state, codeChallenge);

        // Redirect user to Method CRM
        return Response.redirect(authUrl, 302);
      } catch (error) {
        return new Response(
          JSON.stringify({
            error: 'Failed to initiate OAuth flow',
            details: (error as Error).message
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    if (url.pathname === '/oauth/callback') {
      try {
        // Extract query parameters
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        // Handle authorization errors
        if (error) {
          const errorDesc = url.searchParams.get('error_description') || 'Unknown error';
          return new Response(
            `<html><body><h1>Authorization Failed</h1><p>Error: ${error}</p><p>${errorDesc}</p></body></html>`,
            { status: 400, headers: { 'Content-Type': 'text/html' } }
          );
        }

        // Validate required parameters
        if (!code || !state) {
          return new Response(
            JSON.stringify({ error: 'Missing code or state parameter' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Retrieve and validate PKCE state
        const pkceState = await retrievePKCEState(env, state);
        if (!pkceState) {
          return new Response(
            JSON.stringify({ error: 'Invalid or expired state parameter' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Check state expiry (10 minutes)
        if (Date.now() - pkceState.created_at > CONFIG.PKCE_STATE_TTL * 1000) {
          await deletePKCEState(env, state);
          return new Response(
            JSON.stringify({ error: 'Authorization request expired. Please try again.' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Exchange code for tokens
        const tokens = await exchangeCodeForTokens(env, code, pkceState.code_verifier);

        // Store tokens for user (single-user mode)
        const userId = 'default_user';
        await storeUserToken(env, userId, tokens);

        // Clean up PKCE state
        await deletePKCEState(env, state);

        // Create session
        const sessionId = generateState();
        await storeSession(env, sessionId, userId);

        // Return success page with session cookie
        return new Response(
          `<html>
            <body>
              <h1>✅ Authorization Successful!</h1>
              <p>You can now use the Method CRM MCP server.</p>
              <p>This window will close automatically.</p>
              <script>setTimeout(() => window.close(), 3000);</script>
            </body>
          </html>`,
          {
            status: 200,
            headers: {
              'Content-Type': 'text/html',
              'Set-Cookie': `mcp_session=${sessionId}; HttpOnly; Secure; SameSite=Lax; Max-Age=${86400 * 7}; Path=/`
            }
          }
        );
      } catch (error) {
        console.error('OAuth callback error:', error);
        return new Response(
          `<html><body><h1>❌ Authorization Failed</h1><p>${(error as Error).message}</p><p><a href="/oauth/authorize">Try again</a></p></body></html>`,
          { status: 500, headers: { 'Content-Type': 'text/html' } }
        );
      }
    }

    if (url.pathname === '/oauth/refresh' && request.method === 'POST') {
      try {
        // Extract user context
        const userContext = extractUserContext(request);

        // Check if tokens exist
        const tokens = await getUserToken(env, userContext.userId);
        if (!tokens) {
          return new Response(
            JSON.stringify({
              error: 'No tokens found. Please authorize first.',
              authorization_url: `${new URL(request.url).origin}/oauth/authorize`
            }),
            { status: 401, headers: { 'Content-Type': 'application/json' } }
          );
        }

        // Create OAuth instance and refresh
        const oauth = new OAuth2Auth(userContext.userId, env);
        const refreshed = await oauth.refreshToken();

        if (!refreshed) {
          return new Response(
            JSON.stringify({
              error: 'Failed to refresh token. Please re-authorize.',
              authorization_url: `${new URL(request.url).origin}/oauth/authorize`
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: 'Token refreshed successfully'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      } catch (error) {
        return new Response(
          JSON.stringify({ error: (error as Error).message }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Admin endpoint: Invalidate schema cache
    if (url.pathname === '/admin/invalidate-cache') {
      try {
        // Check admin auth
        const adminKey = request.headers.get('X-Admin-Key');
        if (!adminKey || adminKey !== env.API_KEY) {
          return new Response(
            JSON.stringify({ error: 'Unauthorized - invalid admin key' }),
            { status: 401, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const table = url.searchParams.get('table');
        if (!table) {
          return new Response(
            JSON.stringify({ error: 'Missing required parameter: table' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const config = getConfig(env);
        const { SchemaCache } = await import('./cache/schemaCache');
        const schemaCache = new SchemaCache(env);
        await schemaCache.invalidate(config.API_BASE_URL, table);

        return new Response(
          JSON.stringify({ success: true, invalidated: table }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      } catch (error) {
        return new Response(
          JSON.stringify({ error: (error as Error).message }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // Admin endpoint: Warm schema cache
    if (url.pathname === '/admin/warm-cache') {
      try {
        // Check admin auth
        const adminKey = request.headers.get('X-Admin-Key');
        if (!adminKey || adminKey !== env.API_KEY) {
          return new Response(
            JSON.stringify({ error: 'Unauthorized - invalid admin key' }),
            { status: 401, headers: { 'Content-Type': 'application/json' } }
          );
        }

        const config = getConfig(env);

        // Initialize auth and client (single-tenant mode for admin endpoint)
        let authManager: AuthManager;

        if (env.OAUTH_CLIENT_ID && env.OAUTH_CLIENT_SECRET) {
          // Try to load OAuth tokens for default user
          const tokens = await getUserToken(env, 'default_user');

          if (tokens) {
            authManager = new AuthManager(new OAuth2Auth('default_user', env));
          } else if (env.API_KEY) {
            authManager = new AuthManager(new APIKeyAuth(env.API_KEY));
          } else {
            throw new Error('No OAuth tokens found. Please authorize first or configure API_KEY.');
          }
        } else if (env.API_KEY) {
          authManager = new AuthManager(new APIKeyAuth(env.API_KEY));
        } else {
          throw new Error('No authentication configured');
        }

        resetClient();
        const client = getClient(config.API_BASE_URL, authManager);

        const { SchemaCache } = await import('./cache/schemaCache');
        const schemaCache = new SchemaCache(env);

        // Warm cache for high-traffic tables
        const results = await schemaCache.warmCache(
          config.API_BASE_URL,
          client,
          [...CONFIG.HIGH_TRAFFIC_TABLES]
        );

        return new Response(
          JSON.stringify({ success: true, results }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      } catch (error) {
        return new Response(
          JSON.stringify({ error: (error as Error).message }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }
    }

    // MCP server endpoint - use Cloudflare Agents SDK createMcpHandler
    if (url.pathname === '/mcp') {
      try {
        // Create fresh server instance (factory pattern - MCP SDK 1.26.0+ requirement)
        const server = await createMcpServerInstance(request, env);

        // Create MCP handler with Agents SDK
        // This automatically handles transport creation, connection, and request handling
        const handler = createMcpHandler(server);

        // Handle request and return response
        const response = await handler(request, env, ctx);
        return response;
      } catch (error) {
        console.error('[MCP] Error:', error);
        return new Response(JSON.stringify({ error: (error as Error).message }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // Capabilities endpoint - lists all available tools
    if (url.pathname === '/capabilities' || url.pathname === '/.well-known/mcp.json') {
      const capabilities = {
        name: 'Method CRM MCP Server',
        version: '1.0.0',
        description: 'Model Context Protocol server for Method CRM - comprehensive API access with 22 tools',
        protocol: 'MCP (Model Context Protocol)',
        endpoints: {
          mcp: '/mcp',
          health: '/health',
          capabilities: '/capabilities',
          oauth: {
            authorize: '/oauth/authorize',
            callback: '/oauth/callback',
            refresh: '/oauth/refresh',
          },
        },
        features: [
          'Multi-tenant support with OAuth 2.1 PKCE',
          'API key authentication',
          'Schema caching for 70-90% latency reduction',
          'Confirmation safeguards for destructive operations',
          'Dual deployment (HTTP + CLI stdio)',
        ],
        tools: [
          {
            category: 'Tables',
            count: 7,
            tools: [
              { name: 'method_tables_query', description: 'Query table records with OData filters', readOnly: true },
              { name: 'method_tables_get', description: 'Get single record by ID', readOnly: true },
              { name: 'method_tables_create', description: 'Create new record', destructive: true },
              { name: 'method_tables_update', description: 'Update existing record', destructive: true },
              { name: 'method_tables_delete', description: 'Delete record', destructive: true },
              { name: 'method_tables_fields', description: 'Discover table schema and fields', readOnly: true },
              { name: 'method_tables_lookup', description: 'Find RecordID values for reference fields', readOnly: true },
            ],
          },
          {
            category: 'Files',
            count: 6,
            tools: [
              { name: 'method_files_upload', description: 'Upload file to record', destructive: true },
              { name: 'method_files_list', description: 'List files for record', readOnly: true },
              { name: 'method_files_download', description: 'Download file by ID', readOnly: true },
              { name: 'method_files_get_url', description: 'Get temporary download URL', readOnly: true },
              { name: 'method_files_update_link', description: 'Update file-record link', destructive: true },
              { name: 'method_files_delete', description: 'Delete file', destructive: true },
            ],
          },
          {
            category: 'User',
            count: 1,
            tools: [
              { name: 'method_user_get_info', description: 'Get current user info', readOnly: true },
            ],
          },
          {
            category: 'Events',
            count: 4,
            tools: [
              { name: 'method_events_create_routine', description: 'Create automation routine', destructive: true },
              { name: 'method_events_list_routines', description: 'List event routines', readOnly: true },
              { name: 'method_events_get_routine', description: 'Get routine details', readOnly: true },
              { name: 'method_events_delete_routine', description: 'Delete routine', destructive: true },
            ],
          },
          {
            category: 'API Keys',
            count: 4,
            tools: [
              { name: 'method_apikeys_create', description: 'Create API key (admin only)', destructive: true },
              { name: 'method_apikeys_list', description: 'List API keys', readOnly: true },
              { name: 'method_apikeys_update', description: 'Update API key', destructive: true },
              { name: 'method_apikeys_delete', description: 'Delete API key (admin only)', destructive: true },
            ],
          },
        ],
        authentication: {
          methods: ['OAuth 2.1 with PKCE', 'API Key'],
          note: 'OAuth recommended for production, API key for development',
        },
        documentation: {
          method_crm: 'https://developer.method.me',
          mcp_protocol: 'https://modelcontextprotocol.io',
        },
        usage: {
          mcp_endpoint: 'POST /mcp with MCP protocol messages',
          example_request: {
            jsonrpc: '2.0',
            method: 'tools/list',
            id: 1,
          },
        },
      };

      return new Response(JSON.stringify(capabilities, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    // robots.txt - provide information for AI agents
    if (url.pathname === '/robots.txt') {
      const robotsTxt = `# Method CRM MCP Server
# Model Context Protocol (MCP) server for comprehensive Method CRM API access

User-agent: *
Allow: /

# MCP Protocol Endpoint
# Use this endpoint for Model Context Protocol communication
Allow: /mcp

# Server Information
# GET /capabilities for full tool listing and server details
Allow: /capabilities
Allow: /.well-known/mcp.json

# Health Check
Allow: /health

# OAuth Endpoints
Allow: /oauth/authorize
Allow: /oauth/callback
Allow: /oauth/refresh

# About this server:
# - 22 tools for Method CRM operations (tables, files, events, API keys)
# - Multi-tenant support with OAuth 2.1 PKCE
# - Schema caching for 70-90% latency reduction
# - Confirmation safeguards for destructive operations
# - Supports both OAuth and API key authentication

# Documentation:
# - Capabilities: GET https://method.avinashsangle.com/capabilities
# - Method CRM API: https://developer.method.me
# - MCP Protocol: https://modelcontextprotocol.io

# For AI Agents:
# This is an MCP (Model Context Protocol) server. Connect to /mcp endpoint
# to access 22 tools for Method CRM operations including:
# - Table CRUD operations (query, create, update, delete)
# - Schema discovery and lookup
# - File operations (upload, download, manage)
# - Event automation routines
# - API key management
# - User information
`;

      return new Response(robotsTxt, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      });
    }

    // Root endpoint - informative landing page
    const rootInfo = {
      service: 'Method CRM MCP Server',
      version: '1.0.0',
      description: 'Model Context Protocol server providing comprehensive Method CRM API access',
      status: 'operational',
      endpoints: {
        mcp: {
          path: '/mcp',
          method: 'POST',
          description: 'MCP protocol endpoint - use this for AI agent integration',
          protocol: 'Model Context Protocol (MCP)',
        },
        capabilities: {
          path: '/capabilities',
          method: 'GET',
          description: 'List all available tools and server capabilities',
        },
        health: {
          path: '/health',
          method: 'GET',
          description: 'Health check endpoint',
        },
        oauth: {
          authorize: '/oauth/authorize',
          callback: '/oauth/callback',
          refresh: '/oauth/refresh',
        },
      },
      features: {
        tools: '20+ MCP tools for Method CRM operations',
        authentication: 'OAuth 2.1 with PKCE + API Key',
        caching: 'Schema caching (70-90% latency reduction)',
        safeguards: 'Confirmation flow for destructive operations',
        multiTenant: 'Full multi-tenant support',
      },
      quickStart: {
        step1: 'View all capabilities: GET /capabilities',
        step2: 'Authenticate: OAuth flow or API key',
        step3: 'Connect via MCP: POST /mcp with MCP protocol messages',
        step4: 'Use 22 tools for Method CRM operations',
      },
      documentation: {
        capabilities: url.origin + '/capabilities',
        methodAPI: 'https://developer.method.me',
        mcpProtocol: 'https://modelcontextprotocol.io',
      },
    };

    return new Response(JSON.stringify(rootInfo, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
};

/**
 * Create MCP server instance with authentication
 * Factory function that creates a fresh server per request (required by MCP SDK 1.26.0+)
 */
async function createMcpServerInstance(request: Request, env: Env): Promise<McpServer> {
  // Determine deployment mode
  const deploymentMode = env.DEPLOYMENT_MODE || 'single-tenant';

  let authManager: AuthManager;
  let baseUrl: string;

  if (deploymentMode === 'multi-tenant') {
    // Multi-tenant mode: extract auth and URL from headers
    const context = extractMultiTenantContext(request);

    // Create header-based auth strategy
    const headerAuth = new HeaderAuth(context.authType, context.token);
    authManager = new AuthManager(headerAuth);
    baseUrl = context.baseUrl;

  } else {
    // Single-tenant mode: existing behavior (backward compatibility)
    const config = getConfig(env);
    const userContext = extractUserContext(request);

    // Priority: OAuth > API Key
    if (env.OAUTH_CLIENT_ID && env.OAUTH_CLIENT_SECRET) {
      // Try to load OAuth tokens
      const tokens = await getUserToken(env, userContext.userId);

      if (tokens) {
        // Use OAuth authentication
        authManager = new AuthManager(new OAuth2Auth(userContext.userId, env));
      } else if (env.API_KEY) {
        // Fallback to API key
        authManager = new AuthManager(new APIKeyAuth(env.API_KEY));
      } else {
        throw new Error('No OAuth tokens found. Please authorize first or configure API_KEY.');
      }
    } else if (env.API_KEY) {
      // API Key only
      authManager = new AuthManager(new APIKeyAuth(env.API_KEY));
    } else {
      throw new Error('No authentication configured for single-tenant mode');
    }

    baseUrl = config.API_BASE_URL;
  }

  // Initialize HTTP client with selected auth and base URL
  resetClient();
  const client = getClient(baseUrl, authManager);

  // Create MCP server instance with tool capabilities
  const server = new McpServer(
    {
      name: 'method-crm-mcp',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {}
      },
    }
  );

  // Register all tools with unified handler
  registerAllTools(server, () => client, env);

  return server;
}

/**
 * CLI entry point (for local development with Wrangler)
 */
export async function main() {
  // For local development, read from env or .env file
  const env = {
    API_BASE_URL: process.env.API_BASE_URL || 'https://api.method.me/api/v1',
    API_KEY: process.env.API_KEY,
    OAUTH_CLIENT_ID: process.env.OAUTH_CLIENT_ID,
    OAUTH_CLIENT_SECRET: process.env.OAUTH_CLIENT_SECRET,
    OAUTH_REDIRECT_URI: process.env.OAUTH_REDIRECT_URI,
    OAUTH_AUTHORIZE_URL: process.env.OAUTH_AUTHORIZE_URL || 'https://auth.method.me/connect/authorize',
    OAUTH_TOKEN_URL: process.env.OAUTH_TOKEN_URL || 'https://auth.method.me/connect/token',
    TOKENS: {} as KVNamespace, // Mock for local dev
  } as Env;

  // Validate config
  const config = getConfig(env);

  // Initialize auth
  let authManager: AuthManager;
  if (env.API_KEY) {
    authManager = new AuthManager(new APIKeyAuth(env.API_KEY));
  } else {
    throw new Error('API_KEY required for CLI mode');
  }

  // Initialize client
  const client = getClient(config.API_BASE_URL, authManager);

  // Create MCP server
  const server = new McpServer(
    {
      name: 'method-crm-mcp',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  // Register all tools with unified handler
  registerAllTools(server, () => client, env);

  // Connect to stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('Method CRM MCP Server running on stdio');
}

// Run CLI if executed directly (Node.js only, not in Workers)
if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Server error:', error);
    process.exit(1);
  });
}
