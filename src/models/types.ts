/**
 * TypeScript Types for Method CRM MCP Tools
 * Inferred from Zod schemas for type safety
 */

import { z } from 'zod';
import * as schemas from './schemas';

// ====================
// Enum Types
// ====================

export type ResponseFormat = z.infer<typeof schemas.ResponseFormatEnum>;

// ====================
// Tables Tool Types (5)
// ====================

export type TableQueryInput = z.infer<typeof schemas.TableQueryInputSchema>;
export type TableGetInput = z.infer<typeof schemas.TableGetInputSchema>;
export type TableCreateInput = z.infer<typeof schemas.TableCreateInputSchema>;
export type TableUpdateInput = z.infer<typeof schemas.TableUpdateInputSchema>;
export type TableDeleteInput = z.infer<typeof schemas.TableDeleteInputSchema>;

// ====================
// Files Tool Types (6)
// ====================

export type FileUploadInput = z.infer<typeof schemas.FileUploadInputSchema>;
export type FileListInput = z.infer<typeof schemas.FileListInputSchema>;
export type FileDownloadInput = z.infer<typeof schemas.FileDownloadInputSchema>;
export type FileGetURLInput = z.infer<typeof schemas.FileGetURLInputSchema>;
export type FileUpdateLinkInput = z.infer<typeof schemas.FileUpdateLinkInputSchema>;
export type FileDeleteInput = z.infer<typeof schemas.FileDeleteInputSchema>;

// ====================
// User Tool Types (1)
// ====================

export type UserInfoInput = z.infer<typeof schemas.UserInfoInputSchema>;

// ====================
// Events Tool Types (4)
// ====================

export type EventRoutineCreateInput = z.infer<typeof schemas.EventRoutineCreateInputSchema>;
export type EventRoutineListInput = z.infer<typeof schemas.EventRoutineListInputSchema>;
export type EventRoutineGetInput = z.infer<typeof schemas.EventRoutineGetInputSchema>;
export type EventRoutineDeleteInput = z.infer<typeof schemas.EventRoutineDeleteInputSchema>;

// ====================
// API Keys Tool Types (4)
// ====================

export type APIKeyCreateInput = z.infer<typeof schemas.APIKeyCreateInputSchema>;
export type APIKeyListInput = z.infer<typeof schemas.APIKeyListInputSchema>;
export type APIKeyUpdateInput = z.infer<typeof schemas.APIKeyUpdateInputSchema>;
export type APIKeyDeleteInput = z.infer<typeof schemas.APIKeyDeleteInputSchema>;

// ====================
// Discovery Tool Types (2)
// ====================

export type TableFieldsInput = z.infer<typeof schemas.TableFieldsInputSchema>;
export type TableLookupInput = z.infer<typeof schemas.TableLookupInputSchema>;

// ====================
// Response Types
// ====================

/**
 * Paginated response from Method CRM API
 */
export interface PaginatedResponse<T = any> {
  total?: number; // Unknown for some endpoints
  count: number;
  offset: number;
  limit: number;
  has_more: boolean;
  next_offset?: number;
  next_link?: string;
  data: T[];
}

/**
 * Success response wrapper
 */
export interface SuccessResponse<T = any> {
  success: true;
  message?: string;
  data?: T;
}

/**
 * Error response wrapper
 */
export interface ErrorResponse {
  success: false;
  error: string;
  details?: Record<string, any>;
  suggestion?: string;
  statusCode?: number;
}

/**
 * Generic API response
 */
export type APIResponse<T = any> = SuccessResponse<T> | ErrorResponse;

// ====================
// Method CRM API Types
// ====================

/**
 * OData response structure
 */
export interface ODataResponse<T = any> {
  value: T[];
  '@odata.count'?: number;
  '@odata.nextLink'?: string;
}

/**
 * Record metadata
 */
export interface RecordMetadata {
  RecordId: string;
  CreatedDate?: string;
  ModifiedDate?: string;
  CreatedBy?: string;
  ModifiedBy?: string;
}

/**
 * File metadata
 */
export interface FileMetadata extends RecordMetadata {
  FileName: string;
  FileSize: number;
  ContentType: string;
  LinkTable?: string;
  LinkRecordId?: string;
  Description?: string;
  DownloadUrl?: string;
}

/**
 * Event routine metadata
 */
export interface EventRoutineMetadata extends RecordMetadata {
  Name: string;
  Description?: string;
  TriggerConfig: Record<string, any>;
  Actions: Array<Record<string, any>>;
  Enabled: boolean;
}

/**
 * API key metadata
 */
export interface APIKeyMetadata extends RecordMetadata {
  Name: string;
  Description?: string;
  KeyValue?: string; // Only returned on creation
  Permissions: string[];
  IsActive: boolean;
  LastUsedDate?: string;
}

/**
 * User information
 */
export interface UserInfo {
  UserId: string;
  Email: string;
  Name?: string;
  Role?: string;
  Permissions?: string[];
  CompanyId?: string;
  CompanyName?: string;
}
