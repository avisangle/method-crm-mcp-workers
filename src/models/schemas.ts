/**
 * Zod Schemas for Method CRM MCP Tools
 * Type-safe input validation for all 20 tools
 */

import { z } from 'zod';

// ====================
// Enums
// ====================

export const ResponseFormatEnum = z.enum(['json', 'markdown']);
export type ResponseFormat = z.infer<typeof ResponseFormatEnum>;

// ====================
// Tables Tools Schemas (5)
// ====================

export const TableQueryInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Name of the table to query (e.g., 'Customer', 'Invoice', 'Item')"),

  filter: z.string()
    .max(1000)
    .optional()
    .describe(
      "OData-style filter expression. Examples: " +
      "\"Name eq 'John'\" | \"CreatedDate gt '2024-01-01'\" | " +
      "\"Status eq 'Active' and Email ne null\". " +
      "Operators: eq, ne, gt, ge, lt, le, and, or, not. " +
      "Functions: startswith, endswith, contains"
    ),

  select: z.string()
    .max(500)
    .optional()
    .describe("Comma-separated list of fields to return (e.g., 'Name,Email,Status')"),

  top: z.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of records to return (1-100)"),

  skip: z.number()
    .int()
    .min(0)
    .default(0)
    .describe("Number of records to skip for pagination"),

  orderby: z.string()
    .max(200)
    .optional()
    .describe("Field to sort by with optional direction. Examples: 'CreatedDate desc' | 'Name asc'"),

  expand: z.string()
    .max(200)
    .optional()
    .describe("Comma-separated list of related tables to expand (e.g., 'InvoiceLines,Payments')"),

  aggregate: z.string()
    .max(500)
    .optional()
    .describe(
      "Aggregation expression. Examples: 'count()' | 'sum(Amount)' | " +
      "'groupby((Status),aggregate($count as Total))'"
    ),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' for structured data or 'markdown' for human-readable"),
});

export const TableGetInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Name of the table (e.g., 'Customer', 'Invoice')"),

  record_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the record to retrieve"),

  expand: z.string()
    .max(200)
    .optional()
    .describe("Comma-separated list of related tables to expand"),

  select: z.string()
    .max(500)
    .optional()
    .describe("Comma-separated list of fields to return"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

export const TableCreateInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Name of the table (e.g., 'Customer', 'Invoice', 'ItemInventory')"),

  fields: z.record(z.any())
    .describe(
      "Dictionary of field names and values for the new record. " +
      "Example: {'Name': 'John Doe', 'Email': 'john@example.com', 'Status': 'Active'}"
    ),

  related_records: z.array(z.record(z.any()))
    .max(50)
    .optional()
    .describe(
      "Optional list of related records to create in batch (max 50). " +
      "Each record should have the required fields for creation"
    ),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const TableUpdateInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Name of the table (e.g., 'Customer', 'Invoice')"),

  record_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the record to update"),

  fields: z.record(z.any())
    .describe(
      "Dictionary of field names and values to update. " +
      "Example: {'Name': 'John Doe', 'Email': 'john@example.com', 'Status': 'Active'}"
    ),

  related_records: z.array(z.record(z.any()))
    .max(50)
    .optional()
    .describe(
      "Optional list of related records to update in batch (max 50). " +
      "Each record should have 'RecordId' and fields to update"
    ),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const TableDeleteInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Name of the table (e.g., 'Customer', 'Invoice')"),

  record_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the record to delete"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

// ====================
// Files Tools Schemas (6)
// ====================

export const FileUploadInputSchema = z.object({
  filename: z.string()
    .min(1)
    .max(255)
    .describe("Name of the file to upload (e.g., 'invoice.pdf', 'contract.docx')"),

  content: z.string()
    .describe(
      "Base64-encoded file content. File size limit: 50MB. " +
      "Use standard base64 encoding for binary files"
    )
    .refine(
      (val) => {
        // Rough estimate: base64 is ~4/3 of original size
        const estimatedSize = (val.length * 3) / 4;
        return estimatedSize <= 50 * 1024 * 1024; // 50MB
      },
      { message: "File size exceeds 50MB limit" }
    ),

  link_table: z.string()
    .min(1)
    .max(100)
    .describe("Table name to link this file to (e.g., 'Customer', 'Invoice') - REQUIRED"),

  link_record_id: z.string()
    .min(1)
    .max(100)
    .describe("Record ID to link this file to - REQUIRED"),

  description: z.string()
    .max(500)
    .optional()
    .describe("Optional description of the file"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const FileListInputSchema = z.object({
  table: z.string()
    .max(100)
    .optional()
    .describe("Filter files by linked table name"),

  record_id: z.string()
    .max(100)
    .optional()
    .describe("Filter files by linked record ID"),

  filename_contains: z.string()
    .max(255)
    .optional()
    .describe("Filter files by filename substring"),

  top: z.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of files to return (1-100)"),

  skip: z.number()
    .int()
    .min(0)
    .default(0)
    .describe("Number of files to skip for pagination"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

export const FileDownloadInputSchema = z.object({
  file_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the file to download"),

  return_content: z.boolean()
    .default(true)
    .describe(
      "If true, returns base64-encoded content. " +
      "If false, returns only file metadata"
    ),
});

export const FileGetURLInputSchema = z.object({
  file_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the file"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),
});

export const FileUpdateLinkInputSchema = z.object({
  file_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the file"),

  link_table: z.string()
    .min(1)
    .max(100)
    .describe("New table name to link this file to"),

  link_record_id: z.string()
    .min(1)
    .max(100)
    .describe("New record ID to link this file to"),

  description: z.string()
    .max(500)
    .optional()
    .describe("Updated description of the file"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const FileDeleteInputSchema = z.object({
  file_id: z.string()
    .min(1)
    .max(100)
    .describe("Unique ID of the file to delete"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

// ====================
// User Tools Schemas (1)
// ====================

export const UserInfoInputSchema = z.object({
  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

// ====================
// Events Tools Schemas (4)
// ====================

export const EventRoutineCreateInputSchema = z.object({
  name: z.string()
    .min(1)
    .max(200)
    .describe("Name of the event routine"),

  description: z.string()
    .max(1000)
    .optional()
    .describe("Description of what this routine does"),

  trigger_config: z.record(z.any())
    .describe(
      "Trigger configuration defining when the routine executes. " +
      "Example: {'event': 'record_created', 'table': 'Customer'}"
    ),

  actions: z.array(z.record(z.any()))
    .min(1)
    .describe(
      "List of actions to execute when triggered. " +
      "Example: [{'action': 'send_email', 'to': 'admin@example.com'}]"
    ),

  enabled: z.boolean()
    .default(true)
    .describe("Whether the routine is enabled"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const EventRoutineListInputSchema = z.object({
  top: z.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of routines to return (1-100)"),

  skip: z.number()
    .int()
    .min(0)
    .default(0)
    .describe("Number of routines to skip for pagination"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

export const EventRoutineGetInputSchema = z.object({
  routine_id: z.string()
    .min(1)
    .max(100)
    .describe("ID of the event routine to retrieve"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

export const EventRoutineDeleteInputSchema = z.object({
  routine_id: z.string()
    .min(1)
    .max(100)
    .describe("ID of the event routine to delete"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

// ====================
// API Keys Tools Schemas (4)
// ====================

export const APIKeyCreateInputSchema = z.object({
  name: z.string()
    .min(1)
    .max(200)
    .describe("Name for the API key (e.g., 'Production Server', 'Mobile App')"),

  description: z.string()
    .max(1000)
    .optional()
    .describe("Description of what this key will be used for"),

  permissions: z.array(z.string())
    .optional()
    .describe(
      "List of permissions for this key. " +
      "If omitted, key inherits user's permissions"
    ),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const APIKeyListInputSchema = z.object({
  top: z.number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of keys to return (1-100)"),

  skip: z.number()
    .int()
    .min(0)
    .default(0)
    .describe("Number of keys to skip for pagination"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

export const APIKeyUpdateInputSchema = z.object({
  key_id: z.string()
    .min(1)
    .max(100)
    .describe("ID of the API key to update"),

  name: z.string()
    .min(1)
    .max(200)
    .optional()
    .describe("New name for the API key"),

  description: z.string()
    .max(1000)
    .optional()
    .describe("New description for the API key"),

  permissions: z.array(z.string())
    .optional()
    .describe("Updated list of permissions for this key"),

  is_active: z.boolean()
    .optional()
    .describe("Enable or disable the API key"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

export const APIKeyDeleteInputSchema = z.object({
  key_id: z.string()
    .min(1)
    .max(100)
    .describe("ID of the API key to delete/revoke"),

  response_format: ResponseFormatEnum
    .default('json')
    .optional()
    .describe("Response format: 'json' or 'markdown'"),

  // Safety flag for destructive operations
  _skip_confirmation: z.boolean()
    .optional()
    .describe("Set to true to bypass confirmation for this destructive operation. Use with caution!"),
});

// ====================
// Discovery Tools Schemas (2)
// ====================

export const TableFieldsInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Name of any table in Method CRM (e.g., 'Item', 'Cases', 'Customer')"),

  include_sample_values: z.boolean()
    .default(true)
    .describe("Include sample values to understand data types and patterns"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});

export const TableLookupInputSchema = z.object({
  table: z.string()
    .min(1)
    .max(100)
    .describe("Table to search in (e.g., 'Account', 'ItemType', 'Customer')"),

  search_field: z.string()
    .min(1)
    .max(100)
    .describe("Field name to search on (e.g., 'Name', 'FullName')"),

  search_value: z.string()
    .min(1)
    .max(500)
    .describe("Value to search for"),

  return_fields: z.string()
    .max(500)
    .optional()
    .describe("Comma-separated fields to return (default: 'RecordID,Name')"),

  response_format: ResponseFormatEnum
    .default('json')
    .describe("Output format: 'json' or 'markdown'"),
});
