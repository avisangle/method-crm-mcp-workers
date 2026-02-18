/**
 * API Key Authentication Strategy
 * Simple authentication using Method CRM API key
 */

import type { AuthStrategy } from './manager';

export class APIKeyAuth implements AuthStrategy {
  private apiKey: string;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new Error('API key is required');
    }
    this.apiKey = apiKey;
  }

  /**
   * Get authentication headers
   */
  async getHeaders(): Promise<Record<string, string>> {
    return {
      'Authorization': `APIKey ${this.apiKey}`,
    };
  }

  /**
   * API keys don't expire, so always valid
   */
  async isValid(): Promise<boolean> {
    return true;
  }
}
