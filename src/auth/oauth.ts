/**
 * OAuth 2.1 Authentication with PKCE
 * Implements Authorization Code Flow for Method CRM
 */

import { CONFIG } from '../config';
import type { AuthStrategy } from './manager';
import type { Env } from '../index';

export interface OAuthTokens {
  access_token: string;
  refresh_token: string;
  expires_at: number; // Unix timestamp in ms
  scope: string[];
}

export interface PKCEState {
  code_verifier: string;
  state: string;
  redirect_uri: string;
  created_at: number;
}

/**
 * OAuth 2.1 Authentication Strategy
 */
export class OAuth2Auth implements AuthStrategy {
  private userId: string;
  private env: Env;
  private tokens: OAuthTokens | null = null;

  constructor(userId: string, env: Env) {
    this.userId = userId;
    this.env = env;
  }

  /**
   * Get authentication headers
   */
  async getHeaders(): Promise<Record<string, string>> {
    // Ensure we have valid tokens
    await this.ensureValidToken();

    if (!this.tokens) {
      throw new Error('No OAuth tokens available. Please authenticate.');
    }

    return {
      'Authorization': `Bearer ${this.tokens.access_token}`,
    };
  }

  /**
   * Check if tokens are valid
   */
  async isValid(): Promise<boolean> {
    if (!this.tokens) {
      await this.loadTokens();
    }

    if (!this.tokens) {
      return false;
    }

    // Check if token is expired
    return this.tokens.expires_at > Date.now();
  }

  /**
   * Refresh expired token
   */
  async refreshToken(): Promise<boolean> {
    if (!this.tokens?.refresh_token) {
      return false;
    }

    try {
      const response = await fetch(this.env.OAUTH_TOKEN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: this.tokens.refresh_token,
          client_id: this.env.OAUTH_CLIENT_ID!,
          client_secret: this.env.OAUTH_CLIENT_SECRET!,
        }),
      });

      if (!response.ok) {
        return false;
      }

      const data = await response.json() as any;

      // Update tokens
      this.tokens = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || this.tokens.refresh_token,
        expires_at: Date.now() + (data.expires_in * 1000),
        scope: data.scope?.split(' ') || this.tokens.scope,
      };

      // Store updated tokens
      await this.storeTokens(this.tokens);

      return true;
    } catch (error) {
      console.error('Failed to refresh token:', error);
      return false;
    }
  }

  /**
   * Ensure we have a valid token, refreshing if needed
   */
  private async ensureValidToken(): Promise<void> {
    if (!this.tokens) {
      await this.loadTokens();
    }

    if (!this.tokens) {
      throw new Error('No OAuth tokens available');
    }

    // Check if token needs refresh (within 5 min of expiry)
    const needsRefresh = this.tokens.expires_at < (Date.now() + CONFIG.TOKEN_EXPIRY_BUFFER);

    if (needsRefresh) {
      const refreshed = await this.refreshToken();
      if (!refreshed) {
        throw new Error('Failed to refresh expired token. Please re-authenticate.');
      }
    }
  }

  /**
   * Load tokens from Workers KV
   */
  private async loadTokens(): Promise<void> {
    const key = this.getTokenKey();
    const data = await this.env.TOKENS.get(key, 'json');

    if (data) {
      this.tokens = data as OAuthTokens;
    }
  }

  /**
   * Store tokens in Workers KV
   */
  private async storeTokens(tokens: OAuthTokens): Promise<void> {
    const key = this.getTokenKey();
    const ttl = Math.floor((tokens.expires_at - Date.now()) / 1000);

    await this.env.TOKENS.put(key, JSON.stringify(tokens), {
      expirationTtl: Math.max(ttl, 60), // At least 60 seconds
    });
  }

  /**
   * Get KV key for user tokens
   */
  private getTokenKey(): string {
    return `user:${this.userId}:token`;
  }
}

/**
 * PKCE Helper Functions
 */

/**
 * Generate code verifier (43-128 random characters)
 */
export function generateCodeVerifier(): string {
  const array = new Uint8Array(CONFIG.CODE_VERIFIER_LENGTH);
  crypto.getRandomValues(array);
  return base64UrlEncode(array);
}

/**
 * Generate code challenge from verifier (SHA256 hash)
 */
export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(hash));
}

/**
 * Generate random state parameter
 */
export function generateState(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64UrlEncode(array);
}

/**
 * Base64 URL encoding (no padding)
 */
function base64UrlEncode(buffer: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...buffer));
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

/**
 * Build authorization URL with PKCE
 */
export async function buildAuthorizationUrl(
  env: Env,
  state: string,
  codeChallenge: string
): Promise<string> {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: env.OAUTH_CLIENT_ID!,
    redirect_uri: env.OAUTH_REDIRECT_URI!,
    scope: CONFIG.OAUTH_SCOPES.join(' '),
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return `${env.OAUTH_AUTHORIZE_URL}?${params.toString()}`;
}

/**
 * Exchange authorization code for tokens
 */
export async function exchangeCodeForTokens(
  env: Env,
  code: string,
  codeVerifier: string
): Promise<OAuthTokens> {
  const response = await fetch(env.OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: env.OAUTH_CLIENT_ID!,
      client_secret: env.OAUTH_CLIENT_SECRET!,
      redirect_uri: env.OAUTH_REDIRECT_URI!,
      code_verifier: codeVerifier,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to exchange code for tokens: ${error}`);
  }

  const data = await response.json() as any;

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in * 1000),
    scope: data.scope?.split(' ') || CONFIG.OAUTH_SCOPES,
  };
}

/**
 * Store PKCE state in KV
 */
export async function storePKCEState(
  env: Env,
  state: string,
  pkceState: PKCEState
): Promise<void> {
  const key = `pkce:${state}`;
  await env.TOKENS.put(key, JSON.stringify(pkceState), {
    expirationTtl: CONFIG.PKCE_STATE_TTL,
  });
}

/**
 * Retrieve PKCE state from KV
 */
export async function retrievePKCEState(
  env: Env,
  state: string
): Promise<PKCEState | null> {
  const key = `pkce:${state}`;
  const data = await env.TOKENS.get(key, 'json');
  return data as PKCEState | null;
}

/**
 * Delete PKCE state from KV
 */
export async function deletePKCEState(env: Env, state: string): Promise<void> {
  const key = `pkce:${state}`;
  await env.TOKENS.delete(key);
}

/**
 * Store user tokens in KV
 */
export async function storeUserToken(
  env: Env,
  userId: string,
  tokens: OAuthTokens
): Promise<void> {
  const key = `user:${userId}:token`;
  const ttl = Math.floor((tokens.expires_at - Date.now()) / 1000);

  await env.TOKENS.put(key, JSON.stringify(tokens), {
    expirationTtl: Math.max(ttl, 60),
  });
}

/**
 * Retrieve user tokens from KV
 */
export async function getUserToken(
  env: Env,
  userId: string
): Promise<OAuthTokens | null> {
  const key = `user:${userId}:token`;
  const data = await env.TOKENS.get(key, 'json');
  return data as OAuthTokens | null;
}

/**
 * Revoke user token from KV
 */
export async function revokeUserToken(env: Env, userId: string): Promise<void> {
  const key = `user:${userId}:token`;
  await env.TOKENS.delete(key);
}
