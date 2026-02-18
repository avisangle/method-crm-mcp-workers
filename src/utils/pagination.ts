/**
 * Pagination Utilities
 * Helper functions for handling paginated API responses
 */

import { CONFIG } from '../config';

export interface PaginationInfo {
  total?: number; // Unknown for some Method CRM endpoints
  count: number; // Items in current response
  offset: number; // Current offset
  limit: number; // Page size
  has_more: boolean; // Whether more results exist
  next_offset?: number; // Offset for next page
  next_link?: string; // OData nextLink if provided
}

export interface PaginatedResponse<T = any> {
  value: T[]; // OData standard array name
  '@odata.count'?: number; // Total count (if requested)
  '@odata.nextLink'?: string; // Next page link
}

/**
 * Format pagination info from Method CRM response
 */
export function formatPaginationInfo<T>(
  response: PaginatedResponse<T>,
  limit: number,
  offset: number = 0
): PaginationInfo {
  const count = response.value?.length || 0;
  const total = response['@odata.count'];
  const nextLink = response['@odata.nextLink'];

  // Determine if there are more results
  let has_more = false;
  let next_offset: number | undefined;

  if (nextLink) {
    // Extract skip parameter from nextLink
    const url = new URL(nextLink);
    const skipParam = url.searchParams.get('$skip');
    if (skipParam) {
      next_offset = parseInt(skipParam);
      has_more = true;
    }
  } else if (total !== undefined) {
    // Use total count if available
    has_more = offset + count < total;
    if (has_more) {
      next_offset = offset + limit;
    }
  } else {
    // Assume more results if we got a full page
    has_more = count === limit;
    if (has_more) {
      next_offset = offset + limit;
    }
  }

  return {
    ...(total !== undefined && { total }),
    count,
    offset,
    limit,
    has_more,
    ...(next_offset !== undefined && { next_offset }),
    ...(nextLink && { next_link: nextLink }),
  };
}

/**
 * Validate and normalize pagination parameters
 */
export function normalizePaginationParams(
  top?: number,
  skip?: number
): { top: number; skip: number } {
  const normalizedTop = Math.min(
    Math.max(top || CONFIG.DEFAULT_PAGE_SIZE, 1),
    CONFIG.MAX_PAGE_SIZE
  );

  const normalizedSkip = Math.max(skip || 0, 0);

  return {
    top: normalizedTop,
    skip: normalizedSkip,
  };
}

/**
 * Build pagination query parameters for OData
 */
export function buildPaginationParams(top?: number, skip?: number): Record<string, number> {
  const { top: normalizedTop, skip: normalizedSkip } = normalizePaginationParams(top, skip);

  return {
    $top: normalizedTop,
    $skip: normalizedSkip,
  };
}
