/**
 * Formatting Utilities
 * Response formatters for JSON and Markdown output
 */

/**
 * Format data as JSON response
 */
export function formatJsonResponse(data: any, message?: string): string {
  const response: any = { success: true };

  if (message) {
    response.message = message;
  }

  if (data !== undefined) {
    response.data = data;
  }

  return JSON.stringify(response, null, 2);
}

/**
 * Format array of objects as Markdown table
 */
export function formatMarkdownTable(
  data: Array<Record<string, any>>,
  columns?: string[]
): string {
  if (!data || data.length === 0) {
    return 'No data available.';
  }

  // Determine columns to display
  const cols = columns || Object.keys(data[0]);

  if (cols.length === 0) {
    return 'No columns to display.';
  }

  // Calculate column widths
  const widths: Record<string, number> = {};
  cols.forEach((col) => {
    widths[col] = col.length;
    data.forEach((row) => {
      const value = String(row[col] ?? '');
      widths[col] = Math.max(widths[col], value.length);
    });
  });

  // Build header row
  const header = cols.map((col) => col.padEnd(widths[col])).join(' | ');
  const separator = cols.map((col) => '-'.repeat(widths[col])).join(' | ');

  // Build data rows
  const rows = data.map((row) =>
    cols.map((col) => String(row[col] ?? '').padEnd(widths[col])).join(' | ')
  );

  return `${header}\n${separator}\n${rows.join('\n')}`;
}

/**
 * Format array as Markdown list
 */
export function formatMarkdownList(
  items: any[],
  format: 'bullet' | 'numbered' = 'bullet'
): string {
  if (!items || items.length === 0) {
    return 'No items.';
  }

  return items
    .map((item, index) => {
      const value = typeof item === 'object' ? JSON.stringify(item) : String(item);
      return format === 'numbered' ? `${index + 1}. ${value}` : `- ${value}`;
    })
    .join('\n');
}

/**
 * Format date/time to ISO 8601 string
 */
export function formatDateTime(date: Date | string | number): string {
  const d = new Date(date);
  return d.toISOString();
}

/**
 * Truncate string with ellipsis
 */
export function truncateString(str: string, maxLength: number): string {
  if (!str || str.length <= maxLength) {
    return str;
  }
  return `${str.substring(0, maxLength - 3)}...`;
}

/**
 * Format file size in human-readable format
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Format object as key-value Markdown
 */
export function formatMarkdownKeyValue(obj: Record<string, any>): string {
  const entries = Object.entries(obj);

  if (entries.length === 0) {
    return 'No data.';
  }

  const maxKeyLength = Math.max(...entries.map(([key]) => key.length));

  return entries
    .map(([key, value]) => {
      const paddedKey = key.padEnd(maxKeyLength);
      const valueStr = typeof value === 'object' ? JSON.stringify(value) : String(value);
      return `**${paddedKey}**: ${valueStr}`;
    })
    .join('\n');
}

/**
 * Format success message with optional data
 */
export function formatSuccessMessage(message: string, data?: any): string {
  let output = `✅ ${message}`;

  if (data) {
    output += `\n\n${typeof data === 'object' ? JSON.stringify(data, null, 2) : data}`;
  }

  return output;
}

/**
 * Format error message with optional details
 */
export function formatErrorMessage(error: string, details?: any): string {
  let output = `❌ Error: ${error}`;

  if (details) {
    output += `\n\n${typeof details === 'object' ? JSON.stringify(details, null, 2) : details}`;
  }

  return output;
}
