/**
 * Unified Tool Router
 * Consolidates all 20 tool handlers into a single request handler
 * to avoid multiple setRequestHandler calls that replace each other
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import * as schemas from '../models/schemas';
import type * as types from '../models/types';
import type { MethodAPIClient } from '../client/methodClient';
import type { Env } from '../index';
import { formatSuccessResponse, formatErrorResponse } from '../client/errors';
import { formatPaginationInfo } from '../utils/pagination';
import { formatJsonResponse, formatMarkdownTable, formatMarkdownKeyValue, formatFileSize } from '../utils/formatting';
import { buildQueryParams } from '../utils/query';
import { zodToMcpSchema } from '../utils/schemaConverter';
import { SchemaCache } from '../cache/schemaCache';
import { getConfig, CONFIG } from '../config';
// Confirmation utilities are no longer needed (removed elicitation protocol)
import {
  validateTableFields,
  validateAPIKeyPermissions,
  validateEventRoutineActions
} from '../utils/validation';

/**
 * Helper function to handle confirmation flow for destructive operations
 * Returns null if operation should proceed, returns response object if blocked
 *
 * Note: This uses a simple flag-based approach (_skip_confirmation).
 * For full MCP elicitation protocol support, see:
 * https://modelcontextprotocol.io/specification/draft/client/elicitation
 */
function handleConfirmation(
  toolName: string,
  params: any,
  confirmationMessage: string
): { content: Array<{ type: string; text: string }>; isError?: boolean } | null {

  // Check if confirmation flag is provided
  if (params._skip_confirmation) {
    // Skip confirmation
    if (CONFIG.STRICT_MODE) {
      return {
        content: [{
          type: 'text',
          text: formatErrorResponse(new Error('Strict mode enabled - confirmation required even with _skip_confirmation flag'))
        }],
        isError: true
      };
    }
    console.warn(`⚠️  Skipping confirmation for ${toolName}`);
    return null;

  } else {
    // No confirmation provided - block the operation
    if (CONFIG.FALLBACK_MODE === 'block') {
      return {
        content: [{
          type: 'text',
          text: formatErrorResponse(
            new Error(
              `⚠️ DESTRUCTIVE OPERATION BLOCKED\n\n` +
              `This is a destructive operation that requires confirmation.\n\n` +
              `This operation cannot be undone.`
            )
          )
        }],
        isError: true
      };
    } else if (CONFIG.FALLBACK_MODE === 'require_flag') {
      return {
        content: [{
          type: 'text',
          text: formatErrorResponse(
            new Error(
              `⚠️ DESTRUCTIVE OPERATION BLOCKED\n\n` +
              `${confirmationMessage}\n\n` +
              `To proceed, you must manually set _skip_confirmation: true in the tool parameters.\n\n` +
              `Example: { ...your params..., "_skip_confirmation": true }\n\n` +
              `⚠️ WARNING: This will execute immediately without further confirmation!`
            )
          )
        }],
        isError: true
      };
    } else {
      // allow_with_warning
      console.warn(`⚠️  Executing ${toolName} without confirmation (allow_with_warning mode)`);
      return null;
    }
  }
}

/**
 * Register all tools with unified handler
 */
export function registerAllTools(server: McpServer, getClient: () => MethodAPIClient, env: Env) {
  server.server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;
    const client = getClient();

    // ============================================================================
    // TABLE TOOLS (5)
    // ============================================================================

    if (toolName === 'method_tables_query') {
      try {
        const params = schemas.TableQueryInputSchema.parse(request.params.arguments);

        // Build query parameters
        const queryParams = buildQueryParams({
          filter: params.filter,
          select: params.select ? params.select.split(',') : undefined,
          orderby: params.orderby ? [params.orderby] : undefined,
          top: params.top,
          skip: params.skip,
          expand: params.expand ? params.expand.split(',') : undefined,
        });

        // Add aggregation if specified ($apply for OData aggregation)
        if (params.aggregate) {
          queryParams.$apply = params.aggregate;
        }

        // Make API request
        const endpoint = `tables/${params.table}`;
        const response = await client.get<types.ODataResponse>(endpoint, queryParams);

        // Extract records and metadata
        const records = response.value || [];
        const nextLink = response['@odata.nextLink'];
        const total = response['@odata.count'];

        // Format pagination
        const pagination = formatPaginationInfo(response, params.top || 20, params.skip || 0);

        // Format response based on requested format
        if (params.response_format === 'markdown') {
          if (records.length === 0) {
            return {
              content: [{ type: 'text', text: `# Query Results: ${params.table}\n\nNo records found matching the query.` }],
            };
          }

          const title = total !== undefined
            ? `Query Results: ${params.table} (${pagination.count} of ${total} records)`
            : `Query Results: ${params.table} (${pagination.count} records)`;

          const tableMd = formatMarkdownTable(records);
          const startRecord = (params.skip || 0) + 1;
          const endRecord = (params.skip || 0) + records.length;

          let footer = total !== undefined
            ? `\n\n**Pagination**: Showing records ${startRecord}-${endRecord} of ${total}`
            : `\n\n**Pagination**: Showing records ${startRecord}-${endRecord}`;

          if (pagination.has_more) {
            footer += ` | More records available | Next offset: ${pagination.next_offset}`;
          } else {
            footer += ' | No more records';
          }

          return {
            content: [{ type: 'text', text: `${title}\n\n${tableMd}${footer}` }],
          };
        } else {
          // JSON format
          const result = {
            ...pagination,
            records,
          };
          return {
            content: [{ type: 'text', text: formatJsonResponse(result) }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_tables_get') {
      try {
        const params = schemas.TableGetInputSchema.parse(request.params.arguments);

        // Build query parameters (no $ prefix for Method CRM API)
        const queryParams = buildQueryParams({
          expand: params.expand ? params.expand.split(',') : undefined,
          select: params.select ? params.select.split(',') : undefined,
        });

        // Make API request
        const endpoint = `tables/${params.table}/${params.record_id}`;
        const record = await client.get(endpoint, queryParams);

        // Format response
        if (params.response_format === 'markdown') {
          const content = formatMarkdownKeyValue(record);
          return {
            content: [{ type: 'text', text: `# Record Details: ${params.table}\n\n${content}` }],
          };
        } else {
          return {
            content: [{ type: 'text', text: formatJsonResponse(record, 'Record retrieved successfully') }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_tables_create') {
      try {
        // STEP 1: Validate inputs
        const params = schemas.TableCreateInputSchema.parse(request.params.arguments);

        // Validate table fields (blocks system fields)
        const fieldValidation = validateTableFields(params.table, params.fields, 'create');
        if (!fieldValidation.valid) {
          return {
            content: [{
              type: 'text',
              text: formatErrorResponse(new Error(`Field validation failed:\n${fieldValidation.errors.join('\n')}`))
            }],
            isError: true
          };
        }

        // STEP 2 & 3: Handle confirmation
        const fieldList = Object.keys(params.fields).join(', ');
        const confirmationMessage =
          `You are about to CREATE a new record in table "${params.table}".\n\n` +
          `Fields to set: ${fieldList}\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // STEP 4: Execute operation
        const body: Record<string, any> = { ...params.fields };
        if (params.related_records && params.related_records.length > 0) {
          body.related_records = params.related_records;
        }

        const endpoint = `tables/${params.table}`;
        const record = await client.post(endpoint, body);

        // Format response
        if (params.response_format === 'markdown') {
          const content = formatMarkdownKeyValue(record);
          return {
            content: [{ type: 'text', text: `# Record Created: ${params.table}\n\n✅ Successfully created record\n\n${content}` }],
          };
        } else {
          return {
            content: [{ type: 'text', text: formatJsonResponse(record, 'Record created successfully') }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_tables_update') {
      try {
        // STEP 1: Validate inputs
        const params = schemas.TableUpdateInputSchema.parse(request.params.arguments);

        // Validate table fields (blocks system fields)
        const fieldValidation = validateTableFields(params.table, params.fields, 'update');
        if (!fieldValidation.valid) {
          return {
            content: [{
              type: 'text',
              text: formatErrorResponse(new Error(`Field validation failed:\n${fieldValidation.errors.join('\n')}`))
            }],
            isError: true
          };
        }

        // STEP 2 & 3: Handle confirmation
        const fieldList = Object.keys(params.fields).join(', ');
        const confirmationMessage =
          `You are about to UPDATE record ${params.record_id} in table "${params.table}".\n\n` +
          `Fields to update: ${fieldList}\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // STEP 4: Execute operation
        const body: Record<string, any> = { ...params.fields };
        if (params.related_records && params.related_records.length > 0) {
          body.related_records = params.related_records;
        }

        const endpoint = `tables/${params.table}/${params.record_id}`;
        const record = await client.patch(endpoint, body);

        // Format response
        if (params.response_format === 'markdown') {
          const content = formatMarkdownKeyValue(record);
          return {
            content: [{ type: 'text', text: `# Record Updated: ${params.table}\n\n✅ Successfully updated record\n\n${content}` }],
          };
        } else {
          return {
            content: [{ type: 'text', text: formatJsonResponse(record, 'Record updated successfully') }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_tables_delete') {
      try {
        // STEP 1: Validate inputs
        const params = schemas.TableDeleteInputSchema.parse(request.params.arguments);

        // STEP 2 & 3: Handle confirmation
        const confirmationMessage =
          `You are about to DELETE record ${params.record_id} from table "${params.table}".\n\n` +
          `⚠️ This action CANNOT be undone.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse; // Return elicitation request or error
        }

        // STEP 4: Execute operation (only reached if confirmed or skipped)
        const endpoint = `tables/${params.table}/${params.record_id}`;
        await client.delete(endpoint);

        // Format response
        const message = `Successfully deleted record ${params.record_id} from ${params.table}`;
        if (params.response_format === 'markdown') {
          return {
            content: [{ type: 'text', text: `# Record Deleted\n\n✅ ${message}` }],
          };
        } else {
          return {
            content: [{ type: 'text', text: formatSuccessResponse(undefined, message) }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    // ============================================================================
    // DISCOVERY TOOLS (2)
    // ============================================================================

    if (toolName === 'method_tables_fields') {
      try {
        const params = schemas.TableFieldsInputSchema.parse(request.params.arguments);
        const config = getConfig(env);

        let cachedData;

        // Check feature flag
        if (config.ENABLE_SCHEMA_CACHE !== false) {
          // Use schema cache
          const schemaCache = new SchemaCache(env);
          const baseUrl = config.API_BASE_URL;

          cachedData = await schemaCache.getOrFetch(
            baseUrl,
            params.table,
            client,
            params.include_sample_values ?? true
          );
        } else {
          // Fallback to original implementation (no cache)
          const endpoint = `tables/${params.table}`;
          const queryParams = buildQueryParams({ top: 3 });
          const response = await client.get<types.ODataResponse>(endpoint, queryParams);

          if (!response.value || response.value.length === 0) {
            return {
              content: [{
                type: 'text',
                text: `Table "${params.table}" exists but has no records. Cannot discover fields.`
              }],
            };
          }

          // Analyze all sample records to find all possible fields
          const allFields = new Set<string>();
          response.value.forEach(record => {
            Object.keys(record).forEach(key => allFields.add(key));
          });

          // Build field info with types and samples
          const fieldInfo = Array.from(allFields).map(fieldName => {
            const samples = response.value!
              .map(r => r[fieldName])
              .filter(v => v !== null && v !== undefined);

            return {
              name: fieldName,
              type: samples.length > 0 ? typeof samples[0] : 'unknown',
              nullable: response.value!.some(r => r[fieldName] === null),
              sample_values: params.include_sample_values ? samples.slice(0, 3) : undefined,
            };
          });

          // Sort fields: RecordID first, then alphabetical
          fieldInfo.sort((a, b) => {
            if (a.name === 'RecordID') return -1;
            if (b.name === 'RecordID') return 1;
            return a.name.localeCompare(b.name);
          });

          cachedData = {
            table: params.table,
            total_fields: fieldInfo.length,
            sample_count: response.value.length,
            fields: fieldInfo,
            cached_at: Date.now(),
            tenant_hash: 'uncached',
          };
        }

        // Format response
        if (params.response_format === 'markdown') {
          const fieldList = cachedData.fields
            .map(f => {
              const sampleStr = f.sample_values && f.sample_values.length > 0
                ? ` | Examples: ${f.sample_values.map(v => JSON.stringify(v)).join(', ')}`
                : '';
              return `- **${f.name}** (${f.type}${f.nullable ? ', nullable' : ''})${sampleStr}`;
            })
            .join('\n');

          const cacheInfo = config.ENABLE_SCHEMA_CACHE !== false
            ? `**Cached**: ${new Date(cachedData.cached_at).toISOString()}\n`
            : '';

          return {
            content: [{
              type: 'text',
              text: `# Available Fields: ${params.table}\n\n` +
                    `**Total Fields**: ${cachedData.total_fields}\n` +
                    `**Sample Records Analyzed**: ${cachedData.sample_count}\n` +
                    cacheInfo +
                    `\n## Fields\n\n${fieldList}\n\n` +
                    `**Note**: Fields ending in \`_RecordID\` are references to other tables. Use \`method_tables_lookup\` to find valid IDs.`
            }],
          };
        } else {
          // JSON format with cache metadata
          const responseData: any = {
            table: cachedData.table,
            total_fields: cachedData.total_fields,
            sample_count: cachedData.sample_count,
            fields: cachedData.fields,
          };

          if (config.ENABLE_SCHEMA_CACHE !== false) {
            responseData.cache_metadata = {
              cached_at: new Date(cachedData.cached_at).toISOString(),
              age_seconds: Math.floor((Date.now() - cachedData.cached_at) / 1000),
              tenant_hash: cachedData.tenant_hash,
            };
          }

          return {
            content: [{
              type: 'text',
              text: formatJsonResponse(responseData)
            }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_tables_lookup') {
      try {
        const params = schemas.TableLookupInputSchema.parse(request.params.arguments);

        const filter = `${params.search_field} eq '${params.search_value}'`;
        const selectFields = params.return_fields ? params.return_fields.split(',') : undefined;

        const endpoint = `tables/${params.table}`;
        const queryParams = buildQueryParams({
          filter: filter,
          select: selectFields,
          top: 10,
        });

        const response = await client.get<types.ODataResponse>(endpoint, queryParams);

        const records = response.value || [];

        if (params.response_format === 'markdown') {
          if (records.length === 0) {
            return {
              content: [{
                type: 'text',
                text: `# Lookup: ${params.table}\n\n❌ No records found where **${params.search_field}** = "${params.search_value}"\n\n**Suggestion**: Use \`method_tables_query\` to see available values.`
              }],
            };
          }

          const tableMd = formatMarkdownTable(records);
          return {
            content: [{
              type: 'text',
              text: `# Lookup: ${params.table}\n\n✅ Found ${records.length} record(s) where **${params.search_field}** = "${params.search_value}"\n\n${tableMd}`
            }],
          };
        } else {
          return {
            content: [{
              type: 'text',
              text: formatJsonResponse({
                query: { table: params.table, field: params.search_field, value: params.search_value },
                count: records.length,
                records
              })
            }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    // ============================================================================
    // FILE TOOLS (6)
    // ============================================================================

    if (toolName === 'method_files_upload') {
      try {
        const params = schemas.FileUploadInputSchema.parse(request.params.arguments);

        // Handle confirmation
        const sizeKB = Math.round((params.content.length * 3) / 4 / 1024);
        const confirmationMessage =
          `You are about to UPLOAD file "${params.filename}" (${sizeKB} KB) to table "${params.link_table}".\n\n` +
          `This will consume storage quota.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Decode base64 content
        const base64Data = params.content.replace(/^data:.*?;base64,/, ''); // Remove data URL prefix if present
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        // Check file size (50MB limit)
        const maxSize = 50 * 1024 * 1024;
        if (bytes.length > maxSize) {
          return {
            content: [{
              type: 'text',
              text: formatErrorResponse(
                new Error(`File size (${bytes.length} bytes) exceeds 50MB limit (${maxSize} bytes)`)
              ),
            }],
            isError: true,
          };
        }

        // Create FormData for multipart upload
        const formData = new FormData();
        const blob = new Blob([bytes]);
        formData.append('file', blob, params.filename);

        if (params.link_table) {
          formData.append('table', params.link_table);
        }
        if (params.link_record_id) {
          formData.append('recordId', params.link_record_id);
        }
        if (params.description) {
          formData.append('description', params.description);
        }

        // Get auth headers
        const authHeaders = await client['authManager'].getHeaders();

        // Make multipart request directly (not through client to avoid JSON content-type)
        const baseUrl = env.API_BASE_URL.replace(/\/$/, '');
        const response = await fetch(`${baseUrl}/files`, {
          method: 'POST',
          headers: authHeaders, // Don't set Content-Type, browser sets it with boundary
          body: formData,
        });

        if (!response.ok) {
          if (response.status === 413) {
            throw new Error('File size exceeds 50MB limit or storage quota (10GB) exceeded');
          }
          const errorText = await response.text();
          throw new Error(`Upload failed: ${errorText}`);
        }

        const result = await response.json() as any;

        // Format response
        const responseData = {
          FileId: result.id,
          Filename: result.filename || params.filename,
          FileExtension: result.fileExtension,
          Size: result.size,
          LinkedTable: params.link_table,
          LinkedRecordId: params.link_record_id,
          CreatedBy: result.createdBy,
          UploadedAt: result.createdDate,
        };

        return {
          content: [{
            type: 'text',
            text: formatJsonResponse(responseData, `File '${params.filename}' uploaded successfully`),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_files_list') {
      try {
        const params = schemas.FileListInputSchema.parse(request.params.arguments);

        // Build filter conditions
        const filterParts: string[] = [];
        if (params.table) {
          filterParts.push(`LinkTable eq '${params.table}'`);
        }
        if (params.record_id) {
          filterParts.push(`LinkRecordId eq '${params.record_id}'`);
        }
        if (params.filename_contains) {
          filterParts.push(`contains(FileName, '${params.filename_contains}')`);
        }

        // Build query parameters using buildQueryParams
        const queryParams = buildQueryParams({
          filter: filterParts.length > 0 ? filterParts.join(' and ') : undefined,
          top: params.top || 20,
          skip: params.skip || 0,
        });

        // Make API request
        const response = await client.get<types.ODataResponse>('files', queryParams);
        const files = response.value || [];

        // Format pagination
        const pagination = formatPaginationInfo(response, params.top || 20, params.skip || 0);

        // Format response
        if (params.response_format === 'markdown') {
          if (files.length === 0) {
            return {
              content: [{ type: 'text', text: '# Files\n\nNo files found.' }],
            };
          }

          const formatted = files.map((f: any) => ({
            ID: f.FileId || f.id,
            Filename: f.FileName || f.filename,
            Size: formatFileSize(f.Size || f.size || 0),
            Table: f.LinkTable,
            RecordID: f.LinkRecordId,
          }));

          const tableMd = formatMarkdownTable(formatted);
          return {
            content: [{ type: 'text', text: `# Files (${files.length})\n\n${tableMd}` }],
          };
        } else {
          return {
            content: [{
              type: 'text',
              text: formatJsonResponse({ ...pagination, files }),
            }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_files_download') {
      try {
        const params = schemas.FileDownloadInputSchema.parse(request.params.arguments);

        // Get file metadata
        const fileMetadata = await client.get<any>(`files/${params.file_id}`);

        if (!params.return_content) {
          // Return only metadata
          return {
            content: [{
              type: 'text',
              text: formatJsonResponse(fileMetadata, 'File metadata retrieved'),
            }],
          };
        }

        // Download file content
        const downloadUrl = fileMetadata.DownloadUrl || `${env.API_BASE_URL}/files/${params.file_id}/download`;
        const authHeaders = await client['authManager'].getHeaders();

        const response = await fetch(downloadUrl, {
          headers: authHeaders,
        });

        if (!response.ok) {
          throw new Error(`Failed to download file: ${response.statusText}`);
        }

        // Get file content as ArrayBuffer and convert to base64
        const arrayBuffer = await response.arrayBuffer();
        const bytes = new Uint8Array(arrayBuffer);
        const binaryString = Array.from(bytes).map(b => String.fromCharCode(b)).join('');
        const base64Content = btoa(binaryString);

        return {
          content: [{
            type: 'text',
            text: formatJsonResponse({
              ...fileMetadata,
              content: base64Content,
            }, 'File downloaded successfully'),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_files_get_url') {
      try {
        const params = schemas.FileGetURLInputSchema.parse(request.params.arguments);

        // Get file URL (generates temporary 20-min download link)
        const result = await client.get<any>(`files/${params.file_id}/url`);

        return {
          content: [{
            type: 'text',
            text: formatJsonResponse(result, 'Download URL generated (expires in 20 minutes)'),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_files_update_link') {
      try {
        const params = schemas.FileUpdateLinkInputSchema.parse(request.params.arguments);

        // Handle confirmation
        const confirmationMessage =
          `You are about to UPDATE link for file ${params.file_id}.\n\n` +
          `New link: ${params.link_table}/${params.link_record_id}\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Build update body
        const body: Record<string, any> = {
          LinkTable: params.link_table,
          LinkRecordId: params.link_record_id,
        };

        if (params.description !== undefined) {
          body.Description = params.description;
        }

        // Make API request
        const result = await client.patch(`files/${params.file_id}`, body);

        return {
          content: [{
            type: 'text',
            text: formatJsonResponse(result, 'File link updated successfully'),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_files_delete') {
      try {
        const params = schemas.FileDeleteInputSchema.parse(request.params.arguments);

        // Handle confirmation
        const confirmationMessage =
          `You are about to DELETE file ${params.file_id}.\n\n` +
          `⚠️ This action CANNOT be undone.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Delete file
        await client.delete(`files/${params.file_id}`);

        const message = `File ${params.file_id} deleted successfully`;
        return {
          content: [{
            type: 'text',
            text: formatSuccessResponse(undefined, message),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    // ============================================================================
    // USER TOOLS (1)
    // ============================================================================

    if (toolName === 'method_user_get_info') {
      try {
        const params = schemas.UserInfoInputSchema.parse(request.params.arguments);

        // Make API request to /me endpoint
        const result = await client.get<any>('me');

        // Format response
        if (params.response_format === 'markdown') {
          const lines: string[] = ['# User Information', ''];

          // Format key fields
          if (result.FullName) lines.push(`**Name**: ${result.FullName}`);
          if (result.UserName) lines.push(`**Username**: ${result.UserName}`);
          if (result.Email) lines.push(`**Email**: ${result.Email}`);
          if (result.Role) lines.push(`**Role**: ${result.Role}`);
          if (result.CompanyName) lines.push(`**Company**: ${result.CompanyName}`);

          lines.push('', '## Account Details', '');

          if (result.AccountId) lines.push(`**Account ID**: ${result.AccountId}`);
          if (result.IsActive !== undefined) {
            const status = result.IsActive ? 'Active' : 'Inactive';
            lines.push(`**Status**: ${status}`);
          }
          if (result.CreatedDate) lines.push(`**Account Created**: ${result.CreatedDate}`);
          if (result.LastLogin) lines.push(`**Last Login**: ${result.LastLogin}`);

          if (result.Permissions && result.Permissions.length > 0) {
            lines.push('', '## Permissions', '');
            result.Permissions.forEach((perm: string) => {
              lines.push(`- ${perm}`);
            });
          }

          return {
            content: [{ type: 'text', text: lines.join('\n') }],
          };
        } else {
          return {
            content: [{ type: 'text', text: formatJsonResponse(result) }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    // ============================================================================
    // EVENT TOOLS (4)
    // ============================================================================

    if (toolName === 'method_events_create_routine') {
      try {
        const params = schemas.EventRoutineCreateInputSchema.parse(request.params.arguments);

        // Validate action types
        const actionValidation = validateEventRoutineActions(params.actions);
        if (!actionValidation.valid) {
          return {
            content: [{
              type: 'text',
              text: formatErrorResponse(new Error(`Action validation failed:\n${actionValidation.errors.join('\n')}`))
            }],
            isError: true
          };
        }

        // Handle confirmation
        const confirmationMessage =
          `You are about to CREATE event routine "${params.name}".\n\n` +
          `Triggers: ${JSON.stringify(params.trigger_config)}\n` +
          `Actions: ${params.actions.length} action(s)\n` +
          `Enabled: ${params.enabled}\n\n` +
          `⚠️ This will start triggering automatically when conditions are met.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Build request body
        const body = {
          Name: params.name,
          ...(params.description && { Description: params.description }),
          TriggerConfig: params.trigger_config,
          Actions: params.actions,
          Enabled: params.enabled,
        };

        // Make API request
        const result = await client.post('events/routines', body);

        return {
          content: [{
            type: 'text',
            text: formatJsonResponse(result, `Event routine '${params.name}' created successfully`),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_events_list_routines') {
      try {
        const params = schemas.EventRoutineListInputSchema.parse(request.params.arguments);

        // Build query parameters
        const queryParams = buildQueryParams({
          top: params.top || 20,
          skip: params.skip || 0,
        });

        // Make API request
        const response = await client.get<types.ODataResponse>('events/routines', queryParams);
        const routines = response.value || [];

        // Format pagination
        const pagination = formatPaginationInfo(response, params.top || 20, params.skip || 0);

        // Format response
        if (params.response_format === 'markdown') {
          if (routines.length === 0) {
            return {
              content: [{ type: 'text', text: '# Event Routines\n\nNo event routines found.' }],
            };
          }

          const formatted = routines.map((r: any) => ({
            ID: r.RoutineId || r.id,
            Name: r.Name,
            Enabled: r.Enabled ? 'Yes' : 'No',
            Trigger: r.TriggerConfig?.event || 'N/A',
            Actions: r.Actions?.length || 0,
          }));

          const tableMd = formatMarkdownTable(formatted);
          return {
            content: [{ type: 'text', text: `# Event Routines (${routines.length})\n\n${tableMd}` }],
          };
        } else {
          return {
            content: [{
              type: 'text',
              text: formatJsonResponse({ ...pagination, routines }),
            }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_events_get_routine') {
      try {
        const params = schemas.EventRoutineGetInputSchema.parse(request.params.arguments);

        // Make API request
        const routine = await client.get(`events/routines/${params.routine_id}`);

        // Format response
        if (params.response_format === 'markdown') {
          const content = formatMarkdownKeyValue(routine);
          return {
            content: [{ type: 'text', text: `# Event Routine Details\n\n${content}` }],
          };
        } else {
          return {
            content: [{ type: 'text', text: formatJsonResponse(routine) }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_events_delete_routine') {
      try {
        const params = schemas.EventRoutineDeleteInputSchema.parse(request.params.arguments);

        // Handle confirmation
        const confirmationMessage =
          `You are about to DELETE event routine ${params.routine_id}.\n\n` +
          `⚠️ This action CANNOT be undone.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Make API request
        await client.delete(`events/routines/${params.routine_id}`);

        const message = `Event routine ${params.routine_id} deleted successfully`;
        return {
          content: [{
            type: 'text',
            text: formatSuccessResponse(undefined, message),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    // ============================================================================
    // API KEY TOOLS (4)
    // ============================================================================

    if (toolName === 'method_apikeys_create') {
      try {
        const params = schemas.APIKeyCreateInputSchema.parse(request.params.arguments);

        // Validate permissions if provided
        if (params.permissions) {
          const permValidation = validateAPIKeyPermissions(params.permissions);
          if (!permValidation.valid) {
            return {
              content: [{
                type: 'text',
                text: formatErrorResponse(new Error(`Permission validation failed:\n${permValidation.errors.join('\n')}`))
              }],
              isError: true
            };
          }
        }

        // Handle confirmation
        const permList = params.permissions ? params.permissions.join(', ') : 'inherit user permissions';
        const confirmationMessage =
          `You are about to CREATE API key "${params.name}".\n\n` +
          `Permissions: ${permList}\n\n` +
          `⚠️ This will grant programmatic access to Method CRM.\n` +
          `⚠️ The API key value will only be shown once.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Build request body
        const body: Record<string, any> = {
          Name: params.name,
          ...(params.description && { Description: params.description }),
          ...(params.permissions && { Permissions: params.permissions }),
        };

        // Make API request (requires admin role)
        const result = await client.post('apikeys', body);

        // Note: The API key value is only returned once on creation
        return {
          content: [{
            type: 'text',
            text: formatJsonResponse(result, '⚠️  IMPORTANT: Save this API key now. It will not be shown again.'),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_apikeys_list') {
      try {
        const params = schemas.APIKeyListInputSchema.parse(request.params.arguments);

        // Build query parameters
        const queryParams = buildQueryParams({
          top: params.top || 20,
          skip: params.skip || 0,
        });

        // Make API request
        const response = await client.get<types.ODataResponse>('apikeys', queryParams);
        const keys = response.value || [];

        // Format pagination
        const pagination = formatPaginationInfo(response, params.top || 20, params.skip || 0);

        // Format response
        if (params.response_format === 'markdown') {
          if (keys.length === 0) {
            return {
              content: [{ type: 'text', text: '# API Keys\n\nNo API keys found.' }],
            };
          }

          const formatted = keys.map((k: any) => ({
            ID: k.KeyId || k.id,
            Name: k.Name,
            Created: k.CreatedDate?.substring(0, 10) || 'N/A',
            LastUsed: k.LastUsedDate ? k.LastUsedDate.substring(0, 10) : 'Never',
            Active: k.IsActive ? 'Yes' : 'No',
          }));

          const tableMd = formatMarkdownTable(formatted);
          return {
            content: [{ type: 'text', text: `# API Keys (${keys.length})\n\n${tableMd}\n\n*Note: Key values are masked for security*` }],
          };
        } else {
          return {
            content: [{
              type: 'text',
              text: formatJsonResponse({ ...pagination, keys }),
            }],
          };
        }
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_apikeys_update') {
      try {
        const params = schemas.APIKeyUpdateInputSchema.parse(request.params.arguments);

        // Validate permissions if provided
        if (params.permissions) {
          const permValidation = validateAPIKeyPermissions(params.permissions);
          if (!permValidation.valid) {
            return {
              content: [{
                type: 'text',
                text: formatErrorResponse(new Error(`Permission validation failed:\n${permValidation.errors.join('\n')}`))
              }],
              isError: true
            };
          }
        }

        // Handle confirmation
        const changes: string[] = [];
        if (params.name) changes.push(`name to "${params.name}"`);
        if (params.permissions) changes.push(`permissions to [${params.permissions.join(', ')}]`);
        if (params.is_active !== undefined) changes.push(`active status to ${params.is_active}`);

        const confirmationMessage =
          `You are about to UPDATE API key ${params.key_id}.\n\n` +
          `Changes: ${changes.join(', ')}\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Build request body (only include provided fields)
        const body: Record<string, any> = {};
        if (params.name !== undefined) body.Name = params.name;
        if (params.description !== undefined) body.Description = params.description;
        if (params.permissions !== undefined) body.Permissions = params.permissions;
        if (params.is_active !== undefined) body.IsActive = params.is_active;

        // Make API request
        const result = await client.patch(`apikeys/${params.key_id}`, body);

        return {
          content: [{
            type: 'text',
            text: formatJsonResponse(result, 'API key updated successfully'),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    if (toolName === 'method_apikeys_delete') {
      try {
        const params = schemas.APIKeyDeleteInputSchema.parse(request.params.arguments);

        // Handle confirmation
        const confirmationMessage =
          `You are about to DELETE (revoke) API key ${params.key_id}.\n\n` +
          `⚠️ This action CANNOT be undone.\n` +
          `⚠️ Applications using this key will lose access immediately.\n\n` +
          `Do you want to proceed?`;

        const confirmationResponse = handleConfirmation(toolName, params, confirmationMessage);
        if (confirmationResponse) {
          return confirmationResponse;
        }

        // Make API request (revokes the key)
        await client.delete(`apikeys/${params.key_id}`);

        const message = `API key ${params.key_id} revoked successfully`;
        return {
          content: [{
            type: 'text',
            text: formatSuccessResponse(undefined, message),
          }],
        };
      } catch (error) {
        return {
          content: [{ type: 'text', text: formatErrorResponse(error as Error) }],
          isError: true,
        };
      }
    }

    // ============================================================================
    // UNKNOWN TOOL - Throw error (don't return null)
    // ============================================================================
    throw new Error(`Unknown tool: ${toolName}`);
  });

  // Register tool discovery handler
  server.server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: getAllToolDefinitions()
    };
  });
}

/**
 * Export all tool definitions
 * REORDERED: Discovery tools first to encourage upfront schema exploration
 */
export function getAllToolDefinitions() {
  return [
    // ========================================================================
    // DISCOVERY TOOLS (2) - Use these FIRST!
    // ========================================================================
    {
      name: 'method_tables_fields',
      description: '🔍 DISCOVERY TOOL - Use FIRST before querying/creating records. ' +
                   'Discovers available fields, data types, and sample values for any Method CRM table. ' +
                   'Essential for understanding table structure and avoiding field name errors.',
      inputSchema: zodToMcpSchema(schemas.TableFieldsInputSchema),
    },
    {
      name: 'method_tables_lookup',
      description: '🔍 DISCOVERY TOOL - Look up records to find RecordID values for reference fields. ' +
                   'Essential for finding valid IDs needed in foreign key fields (fields ending in _RecordID). ' +
                   'Use this to find correct values before creating/updating records with relationships.',
      inputSchema: zodToMcpSchema(schemas.TableLookupInputSchema),
    },

    // ========================================================================
    // TABLE TOOLS (5) - CRUD operations
    // ========================================================================
    {
      name: 'method_tables_query',
      description: 'Query records from Method CRM table with filtering, pagination, and aggregation. ' +
                   '⚠️ TIP: Run method_tables_fields FIRST to discover correct field names. ' +
                   'Common patterns: Reference fields end in _RecordID | Date fields: DueDateStart, CreatedDate, LastModifiedDate | ' +
                   'Boolean fields: IsActive, IsPaid | Filter syntax: Use plain names (filter, NOT $filter)',
      inputSchema: zodToMcpSchema(schemas.TableQueryInputSchema),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    {
      name: 'method_tables_get',
      description: 'Get a specific record from Method CRM table by ID. Use expand parameter to include related records.',
      inputSchema: zodToMcpSchema(schemas.TableGetInputSchema),
    },
    {
      name: 'method_tables_create',
      description: 'Create new record in Method CRM table. ' +
                   '⚠️ TIP: Run method_tables_fields FIRST to see required fields and correct field names. ' +
                   'Common patterns: Reference fields must end in _RecordID | Use method_tables_lookup to find valid RecordID values',
      inputSchema: zodToMcpSchema(schemas.TableCreateInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_tables_update',
      description: 'Update existing record in Method CRM table. Only provided fields will be updated.',
      inputSchema: zodToMcpSchema(schemas.TableUpdateInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_tables_delete',
      description: 'Delete record from Method CRM table permanently. Cannot be undone.',
      inputSchema: zodToMcpSchema(schemas.TableDeleteInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    // ========================================================================
    // FILE TOOLS (6)
    // ========================================================================
    {
      name: 'method_files_upload',
      description: 'Upload file to Method CRM and link to table record (max 50MB, 10GB total quota). Must link to existing table/record.',
      inputSchema: zodToMcpSchema(schemas.FileUploadInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_files_list',
      description: 'List files in Method CRM with optional filtering by table, record, or filename.',
      inputSchema: zodToMcpSchema(schemas.FileListInputSchema),
    },
    {
      name: 'method_files_download',
      description: 'Download file from Method CRM by ID. Returns base64-encoded content.',
      inputSchema: zodToMcpSchema(schemas.FileDownloadInputSchema),
    },
    {
      name: 'method_files_get_url',
      description: 'Generate temporary download URL for file (expires in 20 minutes).',
      inputSchema: zodToMcpSchema(schemas.FileGetURLInputSchema),
    },
    {
      name: 'method_files_update_link',
      description: 'Move file to different table/record by updating its link.',
      inputSchema: zodToMcpSchema(schemas.FileUpdateLinkInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_files_delete',
      description: 'Delete file from Method CRM permanently. Cannot be undone.',
      inputSchema: zodToMcpSchema(schemas.FileDeleteInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    // ========================================================================
    // USER TOOLS (1)
    // ========================================================================
    {
      name: 'method_user_get_info',
      description: 'Retrieve information about currently authenticated user including name, email, role, permissions, and account details.',
      inputSchema: zodToMcpSchema(schemas.UserInfoInputSchema),
    },

    // ========================================================================
    // EVENT TOOLS (4) - Automation routines
    // ========================================================================
    {
      name: 'method_events_create_routine',
      description: 'Create event automation routine that triggers actions based on table events (create, update, delete).',
      inputSchema: zodToMcpSchema(schemas.EventRoutineCreateInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_events_list_routines',
      description: 'List all event automation routines with pagination.',
      inputSchema: zodToMcpSchema(schemas.EventRoutineListInputSchema),
    },
    {
      name: 'method_events_get_routine',
      description: 'Get details of specific event routine by ID.',
      inputSchema: zodToMcpSchema(schemas.EventRoutineGetInputSchema),
    },
    {
      name: 'method_events_delete_routine',
      description: 'Delete event automation routine permanently. Cannot be undone.',
      inputSchema: zodToMcpSchema(schemas.EventRoutineDeleteInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },

    // ========================================================================
    // API KEY TOOLS (4) - Requires admin role
    // ========================================================================
    {
      name: 'method_apikeys_create',
      description: 'Create new API key for programmatic access to Method CRM. Requires admin role. Key value is only shown once.',
      inputSchema: zodToMcpSchema(schemas.APIKeyCreateInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_apikeys_list',
      description: 'List all API keys in account with pagination. Key values are masked for security.',
      inputSchema: zodToMcpSchema(schemas.APIKeyListInputSchema),
    },
    {
      name: 'method_apikeys_update',
      description: 'Update API key name, description, permissions, or active status. Requires admin role.',
      inputSchema: zodToMcpSchema(schemas.APIKeyUpdateInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
    {
      name: 'method_apikeys_delete',
      description: 'Revoke API key permanently. Cannot be undone. Requires admin role.',
      inputSchema: zodToMcpSchema(schemas.APIKeyDeleteInputSchema),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false
      }
    },
  ];
}
