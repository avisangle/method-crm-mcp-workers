/**
 * Header-Based Authentication Strategy
 * For multi-tenant deployments where clients provide their own credentials via request headers
 */

import type { AuthStrategy } from './manager';

export class HeaderAuth implements AuthStrategy {
  constructor(
    private authType: 'bearer' | 'apikey',
    private token: string
  ) {
    if (!token || token.trim().length === 0) {
      throw new Error('Token cannot be empty');
    }
  }

  /**
   * Get authentication headers for API requests
   */
  async getHeaders(): Promise<Record<string, string>> {
    if (this.authType === 'bearer') {
      return {
        'Authorization': `Bearer ${this.token}`,
      };
    } else {
      return {
        'Authorization': `APIKey ${this.token}`,
      };
    }
  }

  /**
   * Multi-tenant mode: format validation only
   * The external Method API will verify token validity
   */
  async isValid(): Promise<boolean> {
    return true;
  }

  /**
   * Helper method to get authentication type
   */
  getAuthType(): 'bearer' | 'apikey' {
    return this.authType;
  }
}
