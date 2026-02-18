/**
 * Error Handling
 * Typed error classes for Method CRM API interactions
 */

/**
 * Base error class for all Method API errors
 */
export class MethodAPIError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public responseData?: any,
    public suggestion?: string
  ) {
    super(message);
    this.name = 'MethodAPIError';
    Object.setPrototypeOf(this, MethodAPIError.prototype);
  }
}

/**
 * 401 Unauthorized - Invalid or expired authentication
 */
export class AuthenticationError extends MethodAPIError {
  constructor(message: string = 'Authentication failed', responseData?: any) {
    super(
      message,
      401,
      responseData,
      'Check your API key or refresh your OAuth token. Visit Settings to reconnect.'
    );
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

/**
 * 403 Forbidden - Valid auth but insufficient permissions
 */
export class AuthorizationError extends MethodAPIError {
  constructor(message: string = 'Access forbidden', responseData?: any) {
    super(
      message,
      403,
      responseData,
      'You do not have permission to perform this action. Check your API key or OAuth scope.'
    );
    this.name = 'AuthorizationError';
    Object.setPrototypeOf(this, AuthorizationError.prototype);
  }
}

/**
 * 429 Too Many Requests - Rate limit exceeded
 */
export class RateLimitError extends MethodAPIError {
  constructor(
    message: string = 'Rate limit exceeded',
    public retryAfter?: number,
    responseData?: any
  ) {
    super(
      message,
      429,
      responseData,
      retryAfter
        ? `Rate limit exceeded. Retry after ${retryAfter} seconds.`
        : 'Rate limit exceeded. Please wait before retrying.'
    );
    this.name = 'RateLimitError';
    Object.setPrototypeOf(this, RateLimitError.prototype);
  }
}

/**
 * 404 Not Found - Resource does not exist
 */
export class NotFoundError extends MethodAPIError {
  constructor(message: string = 'Resource not found', responseData?: any) {
    super(
      message,
      404,
      responseData,
      'The requested resource does not exist. Check the ID or table name.'
    );
    this.name = 'NotFoundError';
    Object.setPrototypeOf(this, NotFoundError.prototype);
  }
}

/**
 * 400 Bad Request - Invalid request parameters
 */
export class ValidationError extends MethodAPIError {
  constructor(message: string = 'Validation failed', responseData?: any) {
    super(
      message,
      400,
      responseData,
      'Invalid request parameters. Check the API documentation for correct format.'
    );
    this.name = 'ValidationError';
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

/**
 * 500+ Server Error - Method CRM server issues
 */
export class ServerError extends MethodAPIError {
  constructor(message: string = 'Server error', statusCode: number = 500, responseData?: any) {
    super(
      message,
      statusCode,
      responseData,
      'Method CRM server encountered an error. Please try again later.'
    );
    this.name = 'ServerError';
    Object.setPrototypeOf(this, ServerError.prototype);
  }
}

/**
 * Transform fetch response errors into typed exceptions
 */
export async function transformError(response: Response): Promise<MethodAPIError> {
  let responseData: any;

  const text = await response.text();
  try {
    responseData = JSON.parse(text);
  } catch {
    responseData = text;
  }

  const message = responseData?.error || responseData?.message || response.statusText;

  switch (response.status) {
    case 401:
      return new AuthenticationError(message, responseData);

    case 403:
      return new AuthorizationError(message, responseData);

    case 404:
      return new NotFoundError(message, responseData);

    case 400:
      return new ValidationError(message, responseData);

    case 429: {
      const retryAfter = response.headers.get('Retry-After');
      return new RateLimitError(
        message,
        retryAfter ? parseInt(retryAfter) : undefined,
        responseData
      );
    }

    case 500:
    case 502:
    case 503:
    case 504:
      return new ServerError(message, response.status, responseData);

    default:
      return new MethodAPIError(message, response.status, responseData);
  }
}

/**
 * Response formatter for success
 */
export function formatSuccessResponse<T = any>(data?: T, message?: string) {
  return JSON.stringify({
    success: true,
    ...(message && { message }),
    ...(data !== undefined && { data }),
  });
}

/**
 * Extract invalid field name from API error response
 */
function extractInvalidField(errorResponse: any): string | null {
  const detail = errorResponse?.detail || errorResponse?.error || '';
  const fieldMatch = detail.match(/field names? do not exist.*?:\s*([A-Za-z0-9_,\s]+)/i);
  return fieldMatch?.[1]?.trim() || null;
}

/**
 * Response formatter for errors
 */
export function formatErrorResponse(error: Error | MethodAPIError, details?: Record<string, any>) {
  const errorObj: any = {
    success: false,
    error: error.message,
  };

  if (error instanceof MethodAPIError) {
    if (error.suggestion) {
      errorObj.suggestion = error.suggestion;
    }
    if (error.statusCode) {
      errorObj.statusCode = error.statusCode;
    }
    // Include full API response for debugging
    if (error.responseData) {
      errorObj.api_response = error.responseData;

      // Add helpful troubleshooting hints for common errors
      if (error.statusCode === 400) {
        const invalidField = extractInvalidField(error.responseData);

        errorObj.troubleshooting = [
          "🔍 FIRST STEP: Use 'method_tables_fields' to discover correct field names",
          invalidField
            ? `Field '${invalidField}' may not exist - check available fields first`
            : "Field names are case-sensitive - verify exact spelling",
          "Reference fields end in '_RecordID' - use 'method_tables_lookup' to find valid IDs",
          "Date fields: Use format 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm:ss'",
          "Filter syntax: Use plain names (filter, not $filter)",
          "Boolean fields: Prefixed with 'Is' (e.g., IsActive, IsPaid)",
        ];
      }
    }
  }

  if (details) {
    errorObj.details = details;
  }

  return JSON.stringify(errorObj, null, 2);  // Pretty print for readability
}
