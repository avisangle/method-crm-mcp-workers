/**
 * Schema Cache Type Definitions
 */

export interface CachedSchemaData {
  table: string;
  total_fields: number;
  sample_count: number;
  fields: Array<{
    name: string;
    type: string;
    nullable: boolean;
    sample_values?: any[];
  }>;
  cached_at: number; // Unix timestamp
  tenant_hash: string; // For debugging
}
