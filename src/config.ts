/**
 * Environment Configuration
 * Type-safe access to environment variables with validation
 */

import { z } from 'zod';
import type { Env } from './index';

// Zod schema for environment validation
const envSchema = z.object({
  API_BASE_URL: z.string().url().default('https://api.method.me/api/v1'),
  API_KEY: z.string().optional(),
  OAUTH_CLIENT_ID: z.string().optional(),
  OAUTH_CLIENT_SECRET: z.string().optional(),
  OAUTH_REDIRECT_URI: z.string().url().optional(),
  OAUTH_AUTHORIZE_URL: z.string().url().default('https://auth.method.me/connect/authorize'),
  OAUTH_TOKEN_URL: z.string().url().default('https://auth.method.me/connect/token'),
  ENABLE_SCHEMA_CACHE: z.boolean().default(true).optional(),
});

export type ValidatedEnv = z.infer<typeof envSchema>;

/**
 * Validates and returns type-safe environment configuration
 */
export function getConfig(env: Env): ValidatedEnv {
  const result = envSchema.safeParse({
    API_BASE_URL: env.API_BASE_URL,
    API_KEY: env.API_KEY,
    OAUTH_CLIENT_ID: env.OAUTH_CLIENT_ID,
    OAUTH_CLIENT_SECRET: env.OAUTH_CLIENT_SECRET,
    OAUTH_REDIRECT_URI: env.OAUTH_REDIRECT_URI,
    OAUTH_AUTHORIZE_URL: env.OAUTH_AUTHORIZE_URL,
    OAUTH_TOKEN_URL: env.OAUTH_TOKEN_URL,
    ENABLE_SCHEMA_CACHE: env.ENABLE_SCHEMA_CACHE,
  });

  if (!result.success) {
    throw new Error(`Environment validation failed: ${result.error.message}`);
  }

  // Ensure at least one auth method is configured
  if (!result.data.API_KEY && !result.data.OAUTH_CLIENT_ID) {
    throw new Error('Either API_KEY or OAUTH_CLIENT_ID must be configured');
  }

  return result.data;
}

/**
 * Runtime environment detection
 */
export function isDevelopment(): boolean {
  return typeof process !== 'undefined' && process.env.NODE_ENV === 'development';
}

export function isProduction(): boolean {
  return !isDevelopment();
}

/**
 * Configuration constants
 */
export const CONFIG = {
  // OAuth scopes required for Method CRM
  OAUTH_SCOPES: ['openid', 'api', 'offline_access', 'profile', 'email'],

  // Token lifetime constants
  TOKEN_EXPIRY_BUFFER: 5 * 60 * 1000, // Refresh 5 minutes before expiry
  TOKEN_STORAGE_TTL: 3600, // 1 hour in seconds

  // HTTP client constants
  MAX_RETRIES: 3,
  RETRY_DELAYS: [2000, 4000, 8000], // Exponential backoff in ms
  REQUEST_TIMEOUT: 30000, // 30 seconds

  // Pagination defaults
  DEFAULT_PAGE_SIZE: 10,
  MAX_PAGE_SIZE: 100,

  // PKCE constants
  CODE_VERIFIER_LENGTH: 64, // Between 43-128 chars
  PKCE_STATE_TTL: 600, // 10 minutes in seconds

  // Schema cache TTLs (seconds)
  SCHEMA_CACHE_TTL: 5 * 60, // 5 minutes default
  SCHEMA_CACHE_TTL_HIGH_TRAFFIC: 10 * 60, // 10 minutes for hot tables

  // High-traffic tables (longer cache)
  HIGH_TRAFFIC_TABLES: [
    'Customer',
    'Invoice',
    'Item',
    'Activity',
    'Contact'
  ] as const,

  // Max cache entries per tenant
  MAX_SCHEMA_CACHE_SIZE: 100,

  // Safeguard configuration (flag-based confirmation)
  // 'require_flag' - Require _skip_confirmation: true flag (RECOMMENDED)
  // 'allow_with_warning' - Execute with warning logged
  // 'block' - Block operation entirely
  FALLBACK_MODE: 'require_flag' as 'require_flag' | 'allow_with_warning' | 'block',

  // Strict mode - If true, ignore _skip_confirmation flag and always block
  STRICT_MODE: false,
} as const;
