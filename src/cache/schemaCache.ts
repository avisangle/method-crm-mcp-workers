/**
 * Schema Cache Manager
 * Multi-tenant KV-based caching for table schemas with tiered TTL strategy
 */

import { CONFIG } from '../config';
import { MethodAPIClient } from '../client/methodClient';
import { buildQueryParams } from '../utils/query';
import type { CachedSchemaData } from './types';
import type { ODataResponse } from '../models/types';
import type { Env } from '../index';

/**
 * Generate tenant hash from base URL for cache isolation
 * Uses first 8 bytes of SHA-256 hash = 16 hex characters
 */
async function getTenantHash(baseUrl: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(baseUrl);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = new Uint8Array(hashBuffer);

  // Take first 8 bytes and convert to hex
  return Array.from(hashArray.slice(0, 8))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Get cache TTL based on table name
 * High-traffic tables get longer cache (10 min vs 5 min)
 */
function getSchemaCacheTTL(tableName: string): number {
  if (CONFIG.HIGH_TRAFFIC_TABLES.includes(tableName as any)) {
    return CONFIG.SCHEMA_CACHE_TTL_HIGH_TRAFFIC;
  }
  return CONFIG.SCHEMA_CACHE_TTL;
}

/**
 * Schema Cache Manager
 * Handles KV-based caching with multi-tenant isolation
 */
export class SchemaCache {
  constructor(private env: Env) {}

  /**
   * Get cached schema or fetch from API if not cached
   */
  async getOrFetch(
    baseUrl: string,
    tableName: string,
    client: MethodAPIClient,
    includeSampleValues: boolean = true
  ): Promise<CachedSchemaData> {
    const tenantHash = await getTenantHash(baseUrl);
    const cacheKey = `schema:${tenantHash}:${tableName}`;

    // Try cache first
    try {
      const cached = await this.env.SCHEMAS.get(cacheKey, 'json');
      if (cached) {
        return cached as CachedSchemaData;
      }
    } catch (error) {
      console.error(`Schema cache read error: ${error}. Falling back to API.`);
    }

    // Fetch from API
    const schemaData = await this.fetchSchemaFromAPI(
      client,
      tableName,
      includeSampleValues
    );

    // Add cache metadata
    const cachedData: CachedSchemaData = {
      ...schemaData,
      cached_at: Date.now(),
      tenant_hash: tenantHash,
    };

    // Store with TTL
    try {
      const ttl = getSchemaCacheTTL(tableName);
      await this.env.SCHEMAS.put(cacheKey, JSON.stringify(cachedData), {
        expirationTtl: ttl,
      });
    } catch (error) {
      console.error(`Schema cache write error: ${error}. Data still returned from API.`);
    }

    return cachedData;
  }

  /**
   * Fetch schema from Method CRM API
   * Extracted from original method_tables_fields implementation
   */
  private async fetchSchemaFromAPI(
    client: MethodAPIClient,
    tableName: string,
    includeSampleValues: boolean
  ): Promise<Omit<CachedSchemaData, 'cached_at' | 'tenant_hash'>> {
    // Query 3 sample records
    const endpoint = `tables/${tableName}`;
    const queryParams = buildQueryParams({ top: 3 });
    const response = await client.get<ODataResponse>(endpoint, queryParams);

    if (!response.value || response.value.length === 0) {
      throw new Error(
        `Table "${tableName}" exists but has no records. Cannot discover fields.`
      );
    }

    // Analyze all sample records to find all possible fields
    const allFields = new Set<string>();
    response.value.forEach(record => {
      Object.keys(record).forEach(key => allFields.add(key));
    });

    // Build field info with types and samples
    const fieldInfo = Array.from(allFields).map(fieldName => {
      const samples = response.value!
        .map(r => r[fieldName])
        .filter(v => v !== null && v !== undefined);

      return {
        name: fieldName,
        type: samples.length > 0 ? typeof samples[0] : 'unknown',
        nullable: response.value!.some(r => r[fieldName] === null),
        sample_values: includeSampleValues ? samples.slice(0, 3) : undefined,
      };
    });

    // Sort fields: RecordID first, then alphabetical
    fieldInfo.sort((a, b) => {
      if (a.name === 'RecordID') return -1;
      if (b.name === 'RecordID') return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      table: tableName,
      total_fields: fieldInfo.length,
      sample_count: response.value.length,
      fields: fieldInfo,
    };
  }

  /**
   * Invalidate cached schema for a specific table
   */
  async invalidate(baseUrl: string, tableName: string): Promise<void> {
    const tenantHash = await getTenantHash(baseUrl);
    const cacheKey = `schema:${tenantHash}:${tableName}`;

    try {
      await this.env.SCHEMAS.delete(cacheKey);
    } catch (error) {
      console.error(`Schema cache invalidation error: ${error}`);
      throw error;
    }
  }

  /**
   * Warm cache for high-traffic tables
   * Optional: Used by admin warming endpoint
   */
  async warmCache(
    baseUrl: string,
    client: MethodAPIClient,
    tables: string[]
  ): Promise<{ table: string; status: 'success' | 'failed'; error?: string }[]> {
    const results = await Promise.all(
      tables.map(async (table) => {
        try {
          await this.getOrFetch(baseUrl, table, client, true);
          return { table, status: 'success' as const };
        } catch (error) {
          return {
            table,
            status: 'failed' as const,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      })
    );

    return results;
  }
}
