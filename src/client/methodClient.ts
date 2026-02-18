/**
 * Method CRM API HTTP Client
 * Handles all API communication with retry logic and error transformation
 */

import { CONFIG } from '../config';
import {
  MethodAPIError,
  RateLimitError,
  transformError,
} from './errors';
import type { AuthManager } from '../auth/manager';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: any;
  queryParams?: Record<string, any>;
  headers?: Record<string, string>;
  skipRetry?: boolean;
}

/**
 * Method CRM API Client with retry logic
 */
export class MethodAPIClient {
  private baseUrl: string;
  private authManager: AuthManager;

  constructor(baseUrl: string, authManager: AuthManager) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
    this.authManager = authManager;
  }

  /**
   * Make HTTP request with automatic retry on failures
   */
  async request<T = any>(
    endpoint: string,
    options: RequestOptions = {}
  ): Promise<T> {
    const {
      method = 'GET',
      body,
      queryParams,
      headers: customHeaders = {},
      skipRetry = false,
    } = options;

    // Build URL with query parameters
    const url = this.buildUrl(endpoint, queryParams);

    // Get auth headers
    const authHeaders = await this.authManager.getHeaders();

    // Build request headers
    const headers: Record<string, string> = {
      ...authHeaders,
      ...customHeaders,
    };

    // Add Content-Type for JSON requests (unless multipart)
    if (body && !customHeaders['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    // Build request init
    const init: RequestInit = {
      method,
      headers,
      ...(body && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    };

    // Execute with retry logic
    return skipRetry
      ? this.executeRequest<T>(url, init)
      : this.executeWithRetry<T>(url, init);
  }

  /**
   * Execute request with retry logic
   */
  private async executeWithRetry<T>(url: string, init: RequestInit): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= CONFIG.MAX_RETRIES; attempt++) {
      try {
        return await this.executeRequest<T>(url, init);
      } catch (error) {
        lastError = error as Error;

        // Don't retry on 4xx errors (except 429)
        if (error instanceof MethodAPIError) {
          if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
            if (!(error instanceof RateLimitError)) {
              throw error;
            }
          }
        }

        // Don't retry on last attempt
        if (attempt === CONFIG.MAX_RETRIES) {
          break;
        }

        // Wait before retry with exponential backoff
        const delay = CONFIG.RETRY_DELAYS[attempt] || CONFIG.RETRY_DELAYS[CONFIG.RETRY_DELAYS.length - 1];
        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  /**
   * Execute single request without retry
   */
  private async executeRequest<T>(url: string, init: RequestInit): Promise<T> {
    const response = await fetch(url, init);

    // Handle non-2xx responses
    if (!response.ok) {
      const error = await transformError(response);

      // Handle 401 - try token refresh
      if (response.status === 401) {
        const refreshed = await this.authManager.refreshToken();
        if (refreshed) {
          // Retry request with new token
          const newHeaders = await this.authManager.getHeaders();
          init.headers = { ...init.headers, ...newHeaders };
          const retryResponse = await fetch(url, init);

          if (retryResponse.ok) {
            return this.parseResponse<T>(retryResponse);
          } else {
            throw await transformError(retryResponse);
          }
        }
      }

      throw error;
    }

    return this.parseResponse<T>(response);
  }

  /**
   * Parse response body
   */
  private async parseResponse<T>(response: Response): Promise<T> {
    const contentType = response.headers.get('Content-Type') || '';

    if (contentType.includes('application/json')) {
      return response.json() as Promise<T>;
    }

    // Return text for non-JSON responses
    return response.text() as any;
  }

  /**
   * Build full URL with query parameters
   */
  private buildUrl(endpoint: string, queryParams?: Record<string, any>): string {
    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    let url = `${this.baseUrl}${path}`;

    if (queryParams) {
      const params = new URLSearchParams();

      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          if (Array.isArray(value)) {
            value.forEach((v) => params.append(key, String(v)));
          } else {
            params.append(key, String(value));
          }
        }
      });

      const queryString = params.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    return url;
  }

  /**
   * Convenience method: GET request
   */
  async get<T = any>(endpoint: string, queryParams?: Record<string, any>): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET', queryParams });
  }

  /**
   * Convenience method: POST request
   */
  async post<T = any>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, { method: 'POST', body });
  }

  /**
   * Convenience method: PATCH request
   */
  async patch<T = any>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, { method: 'PATCH', body });
  }

  /**
   * Convenience method: PUT request
   */
  async put<T = any>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, { method: 'PUT', body });
  }

  /**
   * Convenience method: DELETE request
   */
  async delete<T = any>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/**
 * Singleton instance (initialized per request in Workers)
 */
let clientInstance: MethodAPIClient | null = null;

/**
 * Get or create client instance
 */
export function getClient(baseUrl: string, authManager: AuthManager): MethodAPIClient {
  if (!clientInstance) {
    clientInstance = new MethodAPIClient(baseUrl, authManager);
  }
  return clientInstance;
}

/**
 * Reset client instance (useful for testing)
 */
export function resetClient(): void {
  clientInstance = null;
}
