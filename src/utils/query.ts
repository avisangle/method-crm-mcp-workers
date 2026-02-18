/**
 * Query Builder Utilities
 * OData query parameter construction for Method CRM API
 */

export type FilterOperator =
  | 'eq'
  | 'ne'
  | 'gt'
  | 'ge'
  | 'lt'
  | 'le'
  | 'contains'
  | 'startswith'
  | 'endswith';

export interface FilterCondition {
  field: string;
  operator: FilterOperator;
  value: string | number | boolean;
}

/**
 * Build OData $filter string from conditions
 */
export function buildODataFilter(
  filters: FilterCondition[] | Record<string, any>
): string {
  // Handle array format
  if (Array.isArray(filters)) {
    return filters
      .map((f) => buildFilterExpression(f.field, f.operator, f.value))
      .join(' and ');
  }

  // Handle object format (simple equality)
  const conditions = Object.entries(filters).map(([field, value]) =>
    buildFilterExpression(field, 'eq', value)
  );

  return conditions.join(' and ');
}

/**
 * Build single filter expression
 */
function buildFilterExpression(
  field: string,
  operator: FilterOperator,
  value: string | number | boolean
): string {
  const normalizedValue = normalizeValue(value);

  // String functions: contains, startswith, endswith
  if (['contains', 'startswith', 'endswith'].includes(operator)) {
    return `${operator}(${field}, ${normalizedValue})`;
  }

  // Comparison operators: eq, ne, gt, ge, lt, le
  return `${field} ${operator} ${normalizedValue}`;
}

/**
 * Normalize value for OData query
 */
function normalizeValue(value: string | number | boolean): string {
  if (typeof value === 'string') {
    // Escape single quotes and wrap in quotes
    return `'${value.replace(/'/g, "''")}'`;
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  // Numbers
  return String(value);
}

/**
 * Build complete query parameters object
 */
export interface QueryOptions {
  filter?: string | FilterCondition[] | Record<string, any>;
  select?: string[];
  orderby?: string[];
  top?: number;
  skip?: number;
  expand?: string[];
  count?: boolean;
}

/**
 * Build OData query parameters from options
 * Note: Method CRM API uses plain parameter names without $ prefix
 */
export function buildQueryParams(options: QueryOptions): Record<string, any> {
  const params: Record<string, any> = {};

  // filter (NOT $filter - Method CRM doesn't use $ prefix)
  if (options.filter) {
    if (typeof options.filter === 'string') {
      params.filter = options.filter;
    } else {
      params.filter = buildODataFilter(options.filter);
    }
  }

  // select (NOT $select)
  if (options.select && options.select.length > 0) {
    params.select = options.select.join(',');
  }

  // orderby (NOT $orderby)
  if (options.orderby && options.orderby.length > 0) {
    params.orderby = options.orderby.join(',');
  }

  // top (NOT $top)
  if (options.top !== undefined) {
    params.top = options.top;
  }

  // skip (NOT $skip)
  if (options.skip !== undefined) {
    params.skip = options.skip;
  }

  // expand (NOT $expand)
  if (options.expand && options.expand.length > 0) {
    params.expand = options.expand.join(',');
  }

  // count (NOT $count)
  if (options.count) {
    params.count = 'true';
  }

  return params;
}

/**
 * Parse OData filter string to extract conditions
 */
export function parseODataFilter(filterString: string): FilterCondition[] {
  // Simple parser for basic filters
  const conditions: FilterCondition[] = [];

  // Split by 'and' (basic parsing)
  const parts = filterString.split(' and ').map((s) => s.trim());

  for (const part of parts) {
    // Try to parse function format: contains(field, 'value')
    const funcMatch = part.match(/^(contains|startswith|endswith)\((\w+),\s*'([^']*)'\)$/i);
    if (funcMatch) {
      conditions.push({
        field: funcMatch[2],
        operator: funcMatch[1].toLowerCase() as FilterOperator,
        value: funcMatch[3],
      });
      continue;
    }

    // Try to parse comparison format: field eq 'value'
    const compMatch = part.match(/^(\w+)\s+(eq|ne|gt|ge|lt|le)\s+(.+)$/i);
    if (compMatch) {
      let value: string | number | boolean = compMatch[3];

      // Remove quotes from strings
      if (value.startsWith("'") && value.endsWith("'")) {
        value = value.slice(1, -1);
      }

      // Parse booleans
      if (value === 'true') value = true;
      if (value === 'false') value = false;

      // Parse numbers
      if (!isNaN(Number(value))) {
        value = Number(value);
      }

      conditions.push({
        field: compMatch[1],
        operator: compMatch[2].toLowerCase() as FilterOperator,
        value,
      });
    }
  }

  return conditions;
}
