/**
 * Schema Cache Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SchemaCache } from '../../src/cache/schemaCache';
import type { Env } from '../../src/index';
import type { MethodAPIClient } from '../../src/client/methodClient';

describe('SchemaCache', () => {
  let mockEnv: Env;
  let mockClient: MethodAPIClient;
  let mockKV: KVNamespace;

  beforeEach(() => {
    // Mock KV namespace
    mockKV = {
      get: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    } as unknown as KVNamespace;

    // Mock environment
    mockEnv = {
      API_BASE_URL: 'https://test.method.me/api/v1',
      API_KEY: 'test-key',
      OAUTH_AUTHORIZE_URL: 'https://auth.method.me/connect/authorize',
      OAUTH_TOKEN_URL: 'https://auth.method.me/connect/token',
      TOKENS: mockKV,
      SCHEMAS: mockKV,
    } as Env;

    // Mock client
    mockClient = {
      get: vi.fn(),
    } as unknown as MethodAPIClient;
  });

  it('should cache schema after first fetch', async () => {
    const schemaCache = new SchemaCache(mockEnv);

    // Mock API response
    const mockResponse = {
      value: [
        { RecordID: 1, Name: 'Test 1', Email: 'test1@example.com' },
        { RecordID: 2, Name: 'Test 2', Email: 'test2@example.com' },
        { RecordID: 3, Name: 'Test 3', Email: null },
      ],
    };

    vi.mocked(mockClient.get).mockResolvedValue(mockResponse);
    vi.mocked(mockKV.get).mockResolvedValue(null); // Cache miss

    // First request (should hit API)
    const result1 = await schemaCache.getOrFetch(
      'https://test.method.me/api/v1',
      'Customer',
      mockClient,
      true
    );

    expect(result1.table).toBe('Customer');
    expect(result1.total_fields).toBe(3);
    expect(result1.fields.length).toBe(3);
    expect(mockClient.get).toHaveBeenCalledTimes(1);
    expect(mockKV.put).toHaveBeenCalledTimes(1);

    // Verify cache key format
    const putCall = vi.mocked(mockKV.put).mock.calls[0];
    expect(putCall[0]).toMatch(/^schema:[a-f0-9]{16}:Customer$/);
  });

  it('should return cached data on second request', async () => {
    const schemaCache = new SchemaCache(mockEnv);

    const cachedData = {
      table: 'Customer',
      total_fields: 3,
      sample_count: 3,
      fields: [
        { name: 'RecordID', type: 'number', nullable: false, sample_values: [1, 2, 3] },
        { name: 'Name', type: 'string', nullable: false, sample_values: ['Test 1', 'Test 2', 'Test 3'] },
        { name: 'Email', type: 'string', nullable: true, sample_values: ['test1@example.com', 'test2@example.com'] },
      ],
      cached_at: Date.now(),
      tenant_hash: 'abc123def456',
    };

    // Mock cache hit
    vi.mocked(mockKV.get).mockResolvedValue(cachedData);

    const result = await schemaCache.getOrFetch(
      'https://test.method.me/api/v1',
      'Customer',
      mockClient,
      true
    );

    expect(result).toEqual(cachedData);
    expect(mockClient.get).not.toHaveBeenCalled(); // Should not hit API
  });

  it('should isolate cache by tenant (different base URLs)', async () => {
    const schemaCache = new SchemaCache(mockEnv);

    vi.mocked(mockKV.get).mockResolvedValue(null);
    vi.mocked(mockClient.get).mockResolvedValue({
      value: [{ RecordID: 1, Name: 'Test' }],
    });

    // Fetch for tenant A
    await schemaCache.getOrFetch(
      'https://production.method.me/api/v1',
      'Customer',
      mockClient,
      true
    );

    // Fetch for tenant B
    await schemaCache.getOrFetch(
      'https://sandbox.method.me/api/v1',
      'Customer',
      mockClient,
      true
    );

    // Verify different cache keys were used
    const putCalls = vi.mocked(mockKV.put).mock.calls;
    expect(putCalls.length).toBe(2);
    expect(putCalls[0][0]).not.toBe(putCalls[1][0]); // Different cache keys
  });

  it('should invalidate cached schema', async () => {
    const schemaCache = new SchemaCache(mockEnv);

    await schemaCache.invalidate(
      'https://test.method.me/api/v1',
      'Customer'
    );

    expect(mockKV.delete).toHaveBeenCalledTimes(1);
    const deleteCall = vi.mocked(mockKV.delete).mock.calls[0];
    expect(deleteCall[0]).toMatch(/^schema:[a-f0-9]{16}:Customer$/);
  });

  it('should handle empty table gracefully', async () => {
    const schemaCache = new SchemaCache(mockEnv);

    vi.mocked(mockKV.get).mockResolvedValue(null);
    vi.mocked(mockClient.get).mockResolvedValue({ value: [] });

    await expect(
      schemaCache.getOrFetch(
        'https://test.method.me/api/v1',
        'EmptyTable',
        mockClient,
        true
      )
    ).rejects.toThrow('EmptyTable" exists but has no records');
  });

  it('should fallback to API on cache read error', async () => {
    const schemaCache = new SchemaCache(mockEnv);

    // Mock cache read error
    vi.mocked(mockKV.get).mockRejectedValue(new Error('KV unavailable'));
    vi.mocked(mockClient.get).mockResolvedValue({
      value: [{ RecordID: 1, Name: 'Test' }],
    });

    const result = await schemaCache.getOrFetch(
      'https://test.method.me/api/v1',
      'Customer',
      mockClient,
      true
    );

    expect(result.table).toBe('Customer');
    expect(mockClient.get).toHaveBeenCalled(); // Fell back to API
  });
});
