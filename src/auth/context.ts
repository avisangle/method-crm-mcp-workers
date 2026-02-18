/**
 * User Context Management for OAuth and Multi-Tenant Authentication
 * Handles user identification, session management, and header-based auth extraction
 */

import type { Env } from '../index';

export interface UserContext {
  userId: string;
  sessionId?: string;
}

export interface MultiTenantContext {
  authType: 'bearer' | 'apikey';
  token: string;
  baseUrl: string;
  requestId: string;
}

/**
 * Extract user context from request
 * Phase 1: Single-user mode (default_user)
 * Phase 2: Session-based (extract from cookie)
 */
export function extractUserContext(request: Request): UserContext {
  // Single-user mode for initial implementation
  return { userId: 'default_user' };
}

/**
 * Store session mapping in KV
 */
export async function storeSession(
  env: Env,
  sessionId: string,
  userId: string
): Promise<void> {
  await env.TOKENS.put(`session:${sessionId}`, userId, {
    expirationTtl: 86400 * 7, // 7 days
  });
}

/**
 * Retrieve user ID from session
 */
export async function getUserFromSession(
  env: Env,
  sessionId: string
): Promise<string | null> {
  return await env.TOKENS.get(`session:${sessionId}`);
}

/**
 * Create authentication error response with auth URL
 */
export function createAuthErrorResponse(
  message: string,
  authUrl: string
): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: 'AUTHENTICATION_REQUIRED',
        message,
        authorization_url: authUrl,
      }
    }),
    {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    }
  );
}

/**
 * Extract multi-tenant context from request headers
 * For Mode 3 (Multi-Tenant) deployments where clients provide their own credentials
 */
export function extractMultiTenantContext(request: Request): MultiTenantContext {
  const requestId = crypto.randomUUID();

  // Extract base URL (optional, defaults to production)
  const DEFAULT_BASE_URL = 'https://rest.method.me/api/v1';
  const baseUrlHeader = request.headers.get('X-Method-URL');

  let baseUrl: string;

  if (baseUrlHeader) {
    // Validate custom base URL format
    try {
      const url = new URL(baseUrlHeader);
      if (url.protocol !== 'https:') {
        throw new Error('Base URL must use HTTPS protocol');
      }
      baseUrl = baseUrlHeader.replace(/\/$/, ''); // Remove trailing slash
    } catch (error) {
      if (error instanceof Error && error.message.includes('HTTPS')) {
        throw error;
      }
      throw new Error(
        `Invalid base URL format: ${baseUrlHeader}. Must be a valid HTTPS URL.`
      );
    }
  } else {
    // Use default Method CRM production URL
    baseUrl = DEFAULT_BASE_URL;
  }

  // Extract authentication (try Authorization header first)
  const authHeader = request.headers.get('Authorization');
  const apiKeyHeader = request.headers.get('X-Method-API-Key');

  if (authHeader) {
    // Parse Authorization header (Bearer or APIKey)
    const parts = authHeader.trim().split(' ');
    if (parts.length !== 2) {
      throw new Error(
        'Invalid Authorization header format. ' +
        'Use "Authorization: Bearer <token>" or "Authorization: APIKey <key>"'
      );
    }

    const [type, token] = parts;
    const typeUpper = type.toUpperCase();

    if (typeUpper === 'BEARER') {
      return { authType: 'bearer', token, baseUrl, requestId };
    } else if (typeUpper === 'APIKEY') {
      return { authType: 'apikey', token, baseUrl, requestId };
    } else {
      throw new Error(
        `Unsupported Authorization type: ${type}. ` +
        'Use "Bearer" for OAuth tokens or "APIKey" for API keys.'
      );
    }
  } else if (apiKeyHeader) {
    // Use custom header for API Key
    return {
      authType: 'apikey',
      token: apiKeyHeader.trim(),
      baseUrl,
      requestId,
    };
  } else {
    throw new Error(
      'Authentication required. Provide one of:\n' +
      '  - "Authorization: Bearer <oauth_token>" (for OAuth)\n' +
      '  - "Authorization: APIKey <api_key>" (for API Key)\n' +
      '  - "X-Method-API-Key: <api_key>" (alternative)'
    );
  }
}
