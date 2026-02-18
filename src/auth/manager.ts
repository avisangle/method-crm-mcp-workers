/**
 * Authentication Manager
 * Strategy pattern for different auth methods (API Key vs OAuth)
 */

/**
 * Auth strategy interface
 */
export interface AuthStrategy {
  /**
   * Get headers for API requests
   */
  getHeaders(): Promise<Record<string, string>>;

  /**
   * Validate if auth is still valid
   */
  isValid(): Promise<boolean>;

  /**
   * Refresh token if needed (OAuth only)
   */
  refreshToken?(): Promise<boolean>;
}

/**
 * Auth manager that selects appropriate strategy
 */
export class AuthManager implements AuthStrategy {
  private strategy: AuthStrategy;

  constructor(strategy: AuthStrategy) {
    this.strategy = strategy;
  }

  /**
   * Get authentication headers for API requests
   */
  async getHeaders(): Promise<Record<string, string>> {
    return this.strategy.getHeaders();
  }

  /**
   * Check if authentication is valid
   */
  async isValid(): Promise<boolean> {
    return this.strategy.isValid();
  }

  /**
   * Refresh token if supported by strategy
   */
  async refreshToken(): Promise<boolean> {
    if (this.strategy.refreshToken) {
      return this.strategy.refreshToken();
    }
    return false;
  }

  /**
   * Change auth strategy
   */
  setStrategy(strategy: AuthStrategy): void {
    this.strategy = strategy;
  }
}
